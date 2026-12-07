/* PromptForge Studio generation adapter — fal.ai queue API (BYOK).
 *
 * The user brings their own fal.ai API key. It is stored only in the
 * browser's localStorage and sent only to queue.fal.run. PromptForge
 * has no server and never sees the key. Request shaping and response
 * parsing are pure functions so node tests can mock the whole flow
 * without a key; runGeneration takes an injected fetch.
 *
 * fal queue protocol (docs checked 2026-12-07):
 *   POST https://queue.fal.run/{endpoint_id}
 *     Authorization: Key <FAL_KEY>  ->  {request_id, status_url,
 *     response_url, cancel_url}
 *   GET  status_url   -> {status: IN_QUEUE|IN_PROGRESS|COMPLETED|FAILED}
 *   GET  response_url -> model output, here {video: {url}, ...}
 * queue.fal.run serves permissive CORS, so the browser calls it
 * directly. Image inputs accept public URLs or base64 data URIs.
 *
 * Works in the browser (window.PFGenerate) and in Node
 * (module.exports) so tools/test_engine.mjs can exercise it. */
(function (root) {
  "use strict";

  var QUEUE_BASE = "https://queue.fal.run/";

  var MODELS = {
    seedance: {
      id: "seedance",
      label: "Seedance 2.5 Flash",
      t2v: "bytedance/seedance-2.5/flash/text-to-video",
      i2v: "bytedance/seedance-2.5/flash/image-to-video",
      minSeconds: 4, maxSeconds: 30, durations: null,
      aspects: ["16:9", "9:16", "1:1"],
      priceNote: "~$0.30/s at 720p, native audio"
    },
    kling: {
      id: "kling",
      label: "Kling 2.5 Turbo Pro",
      t2v: "fal-ai/kling-video/v2.5-turbo/pro/text-to-video",
      i2v: "fal-ai/kling-video/v2.5-turbo/pro/image-to-video",
      durations: [5, 10],
      aspects: ["16:9", "9:16", "1:1"],
      priceNote: "$0.35 per 5s + $0.07 per extra second"
    }
  };

  function GenError(kind, message, status) {
    var e = new Error(message);
    e.name = "GenError";
    e.kind = kind;
    e.status = status || null;
    return e;
  }

  function snapDuration(model, seconds) {
    var s = Math.round(Number(seconds) || 5);
    if (model.durations) {
      return model.durations.reduce(function (a, b) {
        return Math.abs(b - s) < Math.abs(a - s) ? b : a;
      });
    }
    return Math.max(model.minSeconds, Math.min(model.maxSeconds, s));
  }

  // job: {prompt, aspect, duration, imageUrl?, negativePrompt?}
  // Returns {endpoint, url, body, mode, durationUsed, notes[]}.
  function buildSubmit(modelId, job) {
    var model = MODELS[modelId];
    if (!model) throw GenError("validation", "Unknown generation model: " + modelId);
    if (!job || !String(job.prompt || "").trim()) {
      throw GenError("validation", "Generation needs a non-empty prompt.");
    }
    var notes = [];
    var mode = job.imageUrl ? "i2v" : "t2v";
    var endpoint = mode === "i2v" ? model.i2v : model.t2v;
    var durationUsed = snapDuration(model, job.duration);
    if (durationUsed !== Math.round(Number(job.duration) || 0)) {
      notes.push(model.label + " renders " +
        (model.durations ? model.durations.join("s or ") + "s" : model.minSeconds + "–" + model.maxSeconds + "s") +
        " clips; this " + job.duration + "s segment will render as " + durationUsed + "s.");
    }
    var aspect = job.aspect || "16:9";
    if (model.aspects.indexOf(aspect) < 0) {
      notes.push(model.label + " does not offer " + aspect + "; rendering 16:9 instead.");
      aspect = "16:9";
    }
    var body;
    if (model.id === "seedance") {
      body = {
        prompt: job.prompt,
        duration: String(durationUsed),
        resolution: "720p",
        generate_audio: true,
        return_last_frame: true,
        output_format: "mp4"
      };
      if (mode === "t2v") body.aspect_ratio = aspect;
      else body.image_url = job.imageUrl;
    } else { // kling
      body = {
        prompt: job.prompt,
        duration: String(durationUsed),
        aspect_ratio: aspect,
        negative_prompt: job.negativePrompt || "blur, distort, and low quality",
        cfg_scale: 0.5
      };
      if (mode === "i2v") body.image_url = job.imageUrl;
    }
    return {
      endpoint: endpoint,
      url: QUEUE_BASE + endpoint,
      body: body,
      mode: mode,
      durationUsed: durationUsed,
      notes: notes
    };
  }

  function authHeaders(key) {
    return { "Authorization": "Key " + key, "Content-Type": "application/json" };
  }

  function parseSubmit(json) {
    if (!json || typeof json !== "object") {
      throw GenError("protocol", "fal submit returned no JSON body.");
    }
    if (!json.request_id || !json.status_url || !json.response_url) {
      throw GenError("protocol", "fal submit response is missing request_id/status_url/response_url.");
    }
    return {
      requestId: json.request_id,
      statusUrl: json.status_url,
      responseUrl: json.response_url,
      cancelUrl: json.cancel_url || null
    };
  }

  function parseStatus(json) {
    var raw = json && json.status;
    var state = raw === "COMPLETED" ? "done"
      : raw === "FAILED" ? "failed"
      : raw === "IN_PROGRESS" ? "running"
      : "queued";
    return {
      state: state,
      raw: raw || "UNKNOWN",
      queuePosition: (json && typeof json.queue_position === "number") ? json.queue_position : null
    };
  }

  function parseResult(json) {
    var url = json && json.video && json.video.url;
    if (!url) throw GenError("protocol", "fal result carries no video.url.");
    return {
      videoUrl: url,
      lastFrameUrl: (json.last_frame && json.last_frame.url) || null,
      seed: (typeof json.seed === "number") ? json.seed : null
    };
  }

  function httpError(status, json) {
    var detail = "";
    if (json && typeof json === "object") {
      detail = json.detail || json.message || json.error || "";
      if (Array.isArray(detail)) {
        detail = detail.map(function (d) { return d.msg || JSON.stringify(d); }).join("; ");
      }
    }
    if (status === 401 || status === 403) {
      return GenError("auth", "fal rejected the API key (HTTP " + status + "). Check the key at fal.ai/dashboard/keys." +
        (detail ? " Detail: " + detail : ""), status);
    }
    if (status === 422) {
      return GenError("validation", "fal rejected the request as invalid (HTTP 422)." +
        (detail ? " Detail: " + detail : ""), status);
    }
    if (status === 429) {
      return GenError("rate", "fal rate limit hit (HTTP 429). Wait a minute and try again.", status);
    }
    if (status >= 500) {
      return GenError("server", "fal returned a server error (HTTP " + status + "). Retrying usually clears it.", status);
    }
    return GenError("http", "fal returned HTTP " + status + "." + (detail ? " Detail: " + detail : ""), status);
  }

  function defaultSleep(ms) {
    return new Promise(function (res) { setTimeout(res, ms); });
  }

  async function readJson(res) {
    try { return await res.json(); } catch (e) { return null; }
  }

  // opts: {fetchImpl, key, modelId, job, pollMs, timeoutMs, sleep,
  //        onUpdate, maxPollFailures}
  // Resolves {videoUrl, lastFrameUrl, seed, requestId, endpoint, mode,
  //           durationUsed, notes}. Throws GenError with .kind set.
  async function runGeneration(opts) {
    var fetchImpl = opts.fetchImpl;
    var key = String(opts.key || "").trim();
    if (!key) {
      throw GenError("auth", "No fal API key saved. Paste your own key from fal.ai/dashboard/keys to generate.");
    }
    if (typeof fetchImpl !== "function") {
      throw GenError("protocol", "runGeneration needs a fetch implementation.");
    }
    var pollMs = opts.pollMs || 3000;
    var timeoutMs = opts.timeoutMs || 600000;
    var sleep = opts.sleep || defaultSleep;
    var onUpdate = opts.onUpdate || function () {};
    var maxPollFailures = (typeof opts.maxPollFailures === "number") ? opts.maxPollFailures : 5;
    var now = opts.now || function () { return Date.now(); };

    var submit = buildSubmit(opts.modelId, opts.job);
    var res;
    try {
      res = await fetchImpl(submit.url, {
        method: "POST",
        headers: authHeaders(key),
        body: JSON.stringify(submit.body)
      });
    } catch (e) {
      throw GenError("network", "Could not reach fal.ai (network error). Check the connection and try again.");
    }
    var submitJson = await readJson(res);
    if (!res.ok) throw httpError(res.status, submitJson);
    var ticket = parseSubmit(submitJson);
    var t0 = now();
    onUpdate({ phase: "queued", requestId: ticket.requestId, cancelUrl: ticket.cancelUrl, elapsedMs: 0 });

    var failures = 0;
    while (true) {
      await sleep(pollMs);
      var elapsed = now() - t0;
      if (elapsed > timeoutMs) {
        var te = GenError("timeout",
          "Generation is taking longer than " + Math.round(timeoutMs / 1000) +
          "s. It may still finish on fal — request " + ticket.requestId + " is in your fal dashboard.");
        te.requestId = ticket.requestId;
        throw te;
      }
      var stRes;
      try {
        stRes = await fetchImpl(ticket.statusUrl, { headers: authHeaders(key) });
      } catch (e) {
        failures++;
        if (failures > maxPollFailures) {
          throw GenError("network", "Lost contact with fal.ai while polling. The job may still be running — request " + ticket.requestId + ".");
        }
        continue;
      }
      if (!stRes.ok) {
        if (stRes.status === 401 || stRes.status === 403) throw httpError(stRes.status, await readJson(stRes));
        failures++;
        if (failures > maxPollFailures) throw httpError(stRes.status, await readJson(stRes));
        continue;
      }
      failures = 0;
      var st = parseStatus(await readJson(stRes));
      onUpdate({
        phase: st.state, requestId: ticket.requestId, cancelUrl: ticket.cancelUrl,
        queuePosition: st.queuePosition, elapsedMs: elapsed
      });
      if (st.state === "failed") {
        throw GenError("failed", "fal reported the generation as FAILED (request " + ticket.requestId + "). Try again, or shorten the prompt.");
      }
      if (st.state === "done") break;
    }

    var rRes;
    try {
      rRes = await fetchImpl(ticket.responseUrl, { headers: authHeaders(key) });
    } catch (e) {
      throw GenError("network", "Generation finished but the result could not be fetched (network error). Request " + ticket.requestId + " is in your fal dashboard.");
    }
    var rJson = await readJson(rRes);
    if (!rRes.ok) throw httpError(rRes.status, rJson);
    var result = parseResult(rJson);
    return {
      videoUrl: result.videoUrl,
      lastFrameUrl: result.lastFrameUrl,
      seed: result.seed,
      requestId: ticket.requestId,
      endpoint: submit.endpoint,
      mode: submit.mode,
      durationUsed: submit.durationUsed,
      notes: submit.notes
    };
  }

  async function cancelGeneration(fetchImpl, key, cancelUrl) {
    if (!cancelUrl) return false;
    try {
      var res = await fetchImpl(cancelUrl, { method: "PUT", headers: authHeaders(String(key || "").trim()) });
      return !!res.ok;
    } catch (e) {
      return false;
    }
  }

  var GEN = {
    MODELS: MODELS,
    QUEUE_BASE: QUEUE_BASE,
    GenError: GenError,
    snapDuration: snapDuration,
    buildSubmit: buildSubmit,
    authHeaders: authHeaders,
    parseSubmit: parseSubmit,
    parseStatus: parseStatus,
    parseResult: parseResult,
    httpError: httpError,
    runGeneration: runGeneration,
    cancelGeneration: cancelGeneration
  };

  if (typeof module !== "undefined" && module.exports) module.exports = GEN;
  root.PFGenerate = GEN;
})(typeof window !== "undefined" ? window : globalThis);
