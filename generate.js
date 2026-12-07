/* PromptForge Studio generation adapters — BYOK, browser-direct.
 *
 * The user brings their own API key per provider. Keys live only in
 * the browser's localStorage and are sent only to that provider's API
 * host. PromptForge has no server and never sees them. Request
 * shaping and response parsing are pure functions so node tests can
 * mock every flow without a key; runGeneration takes an injected
 * fetch. All providers are mock-tested only — no real key has been
 * used against any of them yet (checked 2026-12-07).
 *
 * Providers (official docs + CORS preflight probes, 2026-12-07):
 *   fal        fal.ai queue API. POST queue.fal.run/{endpoint} with
 *              "Authorization: Key <key>"; poll status_url, fetch
 *              response_url. Permissive CORS.
 *   ark        Volcengine Ark (Doubao Seedance). Bearer API key.
 *              POST ark.cn-beijing.volces.com/api/v3/contents/
 *              generations/tasks; GET .../tasks/{id}. content[]
 *              text + image_url (public URL or base64 data URI,
 *              role first_frame). return_last_frame -> the query
 *              response carries content.last_frame_url. CORS
 *              preflight echoes the page origin and allows the
 *              Authorization header.
 *   dashscope  Alibaba Bailian (Tongyi Wan). Bearer sk- key +
 *              X-DashScope-Async: enable. POST dashscope.aliyuncs
 *              .com/api/v1/services/aigc/video-generation/video-
 *              synthesis; poll GET /api/v1/tasks/{task_id}. t2v
 *              takes parameters.size "W*H"; i2v takes input.img_url
 *              (URL or base64 data URI) + parameters.resolution.
 *              No last-frame return: continuations capture the
 *              tail frame in-browser. CORS preflight passes.
 *   minimax    MiniMax Hailuo. Bearer key. POST api.minimaxi.com
 *              /v1/video_generation; poll GET /v1/query/video_
 *              generation?task_id=; then GET /v1/files/retrieve
 *              ?file_id= for file.download_url (valid ~1h).
 *              first_frame_image accepts URL or base64 data URL.
 *              Errors ride in base_resp {status_code, status_msg}.
 *              No last-frame return; no cancel endpoint in v1.
 *              CORS preflight passes.
 *
 * Not browser-viable (probed 2026-12-07, handled by copy+open):
 *   Vidu       api.vidu.cn preflight returns allow-methods/headers
 *              but no Access-Control-Allow-Origin, so browsers
 *              block authenticated cross-origin calls.
 *   Kling      official API needs AK/SK JWT (HS256) signing — the
 *              secret key would sit in page storage — and its
 *              preflight answers 401 with no CORS headers.
 *
 * Works in the browser (window.PFGenerate) and in Node
 * (module.exports) so tools/test_engine.mjs can exercise it. */
(function (root) {
  "use strict";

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

  function durationNote(model, job, durationUsed) {
    if (durationUsed === Math.round(Number(job.duration) || 0)) return null;
    return model.label + " renders " +
      (model.durations ? model.durations.join("s or ") + "s" : model.minSeconds + "–" + model.maxSeconds + "s") +
      " clips; this " + job.duration + "s segment will render as " + durationUsed + "s.";
  }

  function checkJob(job) {
    if (!job || !String(job.prompt || "").trim()) {
      throw GenError("validation", "Generation needs a non-empty prompt.");
    }
  }

  // ---------------------------------------------------------------- fal
  var FAL_QUEUE_BASE = "https://queue.fal.run/";

  var fal = {
    id: "fal",
    label: "fal.ai",
    labelZh: "fal.ai",
    keyStore: "pf-studio-fal-key",
    keyUrl: "https://fal.ai/dashboard/keys",
    keyHint: "fal API key",
    costEn: "Seedance 2.5 Flash ≈ $0.30/s at 720p · Kling 2.5 Turbo Pro $0.35 per 5s + $0.07/s. You pay fal directly; nothing is charged by PromptForge.",
    costZh: "Seedance 2.5 Flash 720p 约 $0.30/秒 · Kling 2.5 Turbo Pro 每 5 秒 $0.35 + 每秒 $0.07。费用直接付给 fal，PromptForge 不收任何钱。",
    authHintEn: "fal rejected the key. Check it at fal.ai/dashboard/keys, then save it again.",
    authHintZh: "fal 拒绝了这个 key。去 fal.ai/dashboard/keys 检查后重新保存。",
    canCancel: true,
    returnsLastFrame: "model",
    models: {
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
    },
    authHeaders: function (key) {
      return { "Authorization": "Key " + key, "Content-Type": "application/json" };
    },
    buildSubmit: function (model, job) {
      var notes = [];
      var mode = job.imageUrl ? "i2v" : "t2v";
      var endpoint = mode === "i2v" ? model.i2v : model.t2v;
      var durationUsed = snapDuration(model, job.duration);
      var dn = durationNote(model, job, durationUsed);
      if (dn) notes.push(dn);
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
      return { url: FAL_QUEUE_BASE + endpoint, endpoint: endpoint, body: body, mode: mode, durationUsed: durationUsed, notes: notes };
    },
    parseSubmit: function (json) {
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
    },
    parseStatus: function (json) {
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
    },
    parseResult: function (json) {
      var url = json && json.video && json.video.url;
      if (!url) throw GenError("protocol", "fal result carries no video.url.");
      return {
        videoUrl: url,
        lastFrameUrl: (json.last_frame && json.last_frame.url) || null,
        seed: (typeof json.seed === "number") ? json.seed : null
      };
    },
    httpError: function (status, json) {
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
    },
    cancel: async function (fetchImpl, key, ticket) {
      if (!ticket || !ticket.cancelUrl) return false;
      try {
        var res = await fetchImpl(ticket.cancelUrl, { method: "PUT", headers: fal.authHeaders(key) });
        return !!res.ok;
      } catch (e) { return false; }
    }
  };

  // ------------------------------------------------- Volcengine Ark
  var ARK_BASE = "https://ark.cn-beijing.volces.com/api/v3";

  var ark = {
    id: "ark",
    label: "Volcengine Ark · Seedance",
    labelZh: "火山方舟 · Seedance",
    keyStore: "pf-studio-ark-key",
    keyUrl: "https://console.volcengine.com/ark/region:ark+cn-beijing/apikey",
    keyHint: "Ark API key",
    costEn: "Token-billed; official example ≈ ¥0.99/s for Seedance 2.0 at 720p, ≈ ¥0.80/s for 2.0 Fast (checked 2026-12-07). You pay Volcengine directly.",
    costZh: "按 token 计费；官方示例 Seedance 2.0 720p 约 ¥0.99/秒、2.0 Fast 约 ¥0.80/秒（2026-12-07 核查）。费用直接付给火山引擎。",
    authHintEn: "Ark rejected the key. Check it in the Volcengine Ark console (API Key management), and make sure the Seedance model is activated for your account.",
    authHintZh: "火山方舟拒绝了这个 key。去方舟控制台的 API Key 管理页检查，并确认账号已开通 Seedance 模型。",
    canCancel: true,
    returnsLastFrame: true,
    models: {
      seedance2: {
        id: "seedance2",
        label: "Seedance 2.0",
        model: "doubao-seedance-2-0-260128",
        minSeconds: 4, maxSeconds: 15, durations: null,
        aspects: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
        priceNote: "≈¥0.99/s at 720p"
      },
      seedance2fast: {
        id: "seedance2fast",
        label: "Seedance 2.0 Fast",
        model: "doubao-seedance-2-0-fast-260128",
        minSeconds: 4, maxSeconds: 15, durations: null,
        aspects: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
        priceNote: "≈¥0.80/s at 720p"
      }
    },
    authHeaders: function (key) {
      return { "Authorization": "Bearer " + key, "Content-Type": "application/json" };
    },
    buildSubmit: function (model, job) {
      var notes = [];
      var mode = job.imageUrl ? "i2v" : "t2v";
      var durationUsed = snapDuration(model, job.duration);
      var dn = durationNote(model, job, durationUsed);
      if (dn) notes.push(dn);
      var aspect = job.aspect || "16:9";
      if (model.aspects.indexOf(aspect) < 0) {
        notes.push(model.label + " does not offer " + aspect + "; rendering 16:9 instead.");
        aspect = "16:9";
      }
      var content = [{ type: "text", text: job.prompt }];
      if (mode === "i2v") {
        content.push({ type: "image_url", image_url: { url: job.imageUrl }, role: "first_frame" });
      }
      var body = {
        model: model.model,
        content: content,
        resolution: "720p",
        ratio: aspect,
        duration: durationUsed,
        generate_audio: true,
        return_last_frame: true,
        watermark: false
      };
      return { url: ARK_BASE + "/contents/generations/tasks", endpoint: model.model, body: body, mode: mode, durationUsed: durationUsed, notes: notes };
    },
    parseSubmit: function (json) {
      if (!json || typeof json !== "object" || !json.id) {
        throw GenError("protocol", "Ark submit response is missing the task id.");
      }
      return {
        requestId: json.id,
        statusUrl: ARK_BASE + "/contents/generations/tasks/" + encodeURIComponent(json.id),
        responseUrl: null,
        cancelUrl: ARK_BASE + "/contents/generations/tasks/" + encodeURIComponent(json.id)
      };
    },
    parseStatus: function (json) {
      var raw = json && json.status;
      var state = raw === "succeeded" ? "done"
        : (raw === "failed" || raw === "expired" || raw === "cancelled") ? "failed"
        : raw === "running" ? "running"
        : "queued";
      var out = { state: state, raw: raw || "UNKNOWN", queuePosition: null };
      if (state === "done") out.result = ark.parseResult(json);
      if (state === "failed" && json && json.error && json.error.message) {
        out.failMessage = json.error.message;
      }
      return out;
    },
    parseResult: function (json) {
      var c = json && json.content;
      var url = c && c.video_url;
      if (!url) throw GenError("protocol", "Ark result carries no content.video_url.");
      return {
        videoUrl: url,
        lastFrameUrl: c.last_frame_url || null,
        seed: null
      };
    },
    httpError: function (status, json) {
      var detail = "";
      if (json && typeof json === "object") {
        if (json.error && typeof json.error === "object") detail = json.error.message || json.error.code || "";
        else detail = json.message || json.code || "";
      }
      if (status === 401 || status === 403) {
        return GenError("auth", "Ark rejected the API key (HTTP " + status + "). Check the key and model activation in the Volcengine Ark console." +
          (detail ? " Detail: " + detail : ""), status);
      }
      if (status === 429) {
        return GenError("rate", "Ark rate limit hit (HTTP 429). Wait a minute and try again.", status);
      }
      if (status >= 500) {
        return GenError("server", "Ark returned a server error (HTTP " + status + "). Retrying usually clears it.", status);
      }
      if (status === 400 || status === 422) {
        return GenError("validation", "Ark rejected the request as invalid (HTTP " + status + ")." +
          (detail ? " Detail: " + detail : ""), status);
      }
      return GenError("http", "Ark returned HTTP " + status + "." + (detail ? " Detail: " + detail : ""), status);
    },
    cancel: async function (fetchImpl, key, ticket) {
      if (!ticket || !ticket.cancelUrl) return false;
      try {
        var res = await fetchImpl(ticket.cancelUrl, { method: "DELETE", headers: ark.authHeaders(key) });
        return !!res.ok;
      } catch (e) { return false; }
    }
  };

  // ------------------------------------------------- Alibaba DashScope
  var DS_BASE = "https://dashscope.aliyuncs.com/api/v1";
  var DS_SIZES = {
    "16:9": "1280*720", "9:16": "720*1280", "1:1": "960*960",
    "4:3": "1088*832", "3:4": "832*1088"
  };

  var dashscope = {
    id: "dashscope",
    label: "Alibaba Bailian · Wan",
    labelZh: "阿里百炼 · 通义万相",
    keyStore: "pf-studio-dashscope-key",
    keyUrl: "https://help.aliyun.com/zh/model-studio/get-api-key",
    keyHint: "DashScope API key (sk-…)",
    costEn: "Wan 2.6 ¥0.60/s at 720P · ¥1.00/s at 1080P; i2v Flash ¥0.30/s at 720P (checked 2026-12-07). You pay Alibaba Cloud directly.",
    costZh: "万相 2.6 720P ¥0.60/秒 · 1080P ¥1.00/秒；图生 Flash 720P ¥0.30/秒（2026-12-07 核查）。费用直接付给阿里云。",
    authHintEn: "DashScope rejected the key. Check it in the Bailian console — the key, model and endpoint must all be in the same region (this page uses Beijing).",
    authHintZh: "百炼拒绝了这个 key。去百炼控制台检查——key、模型、接入点必须同一地域（本页用北京地域）。",
    canCancel: true,
    returnsLastFrame: false,
    models: {
      wan26: {
        id: "wan26",
        label: "Wan 2.6",
        t2vModel: "wan2.6-t2v",
        i2vModel: "wan2.6-i2v",
        minSeconds: 2, maxSeconds: 15, durations: null,
        aspects: ["16:9", "9:16", "1:1", "4:3", "3:4"],
        priceNote: "¥0.60/s at 720P"
      },
      wan26flash: {
        id: "wan26flash",
        label: "Wan 2.6 Flash (i2v)",
        t2vModel: "wan2.6-t2v",
        i2vModel: "wan2.6-i2v-flash",
        minSeconds: 2, maxSeconds: 15, durations: null,
        aspects: ["16:9", "9:16", "1:1", "4:3", "3:4"],
        priceNote: "i2v ¥0.30/s at 720P"
      }
    },
    authHeaders: function (key) {
      return {
        "Authorization": "Bearer " + key,
        "Content-Type": "application/json",
        "X-DashScope-Async": "enable"
      };
    },
    buildSubmit: function (model, job) {
      var notes = [];
      var mode = job.imageUrl ? "i2v" : "t2v";
      var durationUsed = snapDuration(model, job.duration);
      var dn = durationNote(model, job, durationUsed);
      if (dn) notes.push(dn);
      var aspect = job.aspect || "16:9";
      if (model.aspects.indexOf(aspect) < 0) {
        notes.push(model.label + " does not offer " + aspect + "; rendering 16:9 instead.");
        aspect = "16:9";
      }
      if (model.id === "wan26flash" && mode === "t2v") {
        notes.push("Wan 2.6 Flash is image-to-video only; this text-to-video segment runs on wan2.6-t2v.");
      }
      var input = { prompt: job.prompt };
      if (job.negativePrompt) input.negative_prompt = job.negativePrompt;
      var parameters = { duration: durationUsed, prompt_extend: false, watermark: false };
      if (mode === "i2v") {
        input.img_url = job.imageUrl;
        parameters.resolution = "720P";
        notes.push("Wan image-to-video keeps the first frame's aspect ratio; the " + aspect + " setting applies to text-to-video segments.");
      } else {
        parameters.size = DS_SIZES[aspect];
      }
      var body = {
        model: mode === "i2v" ? model.i2vModel : model.t2vModel,
        input: input,
        parameters: parameters
      };
      return {
        url: DS_BASE + "/services/aigc/video-generation/video-synthesis",
        endpoint: body.model, body: body, mode: mode, durationUsed: durationUsed, notes: notes
      };
    },
    parseSubmit: function (json) {
      var out = json && json.output;
      if (!out || !out.task_id) {
        throw GenError("protocol", "DashScope submit response is missing output.task_id.");
      }
      return {
        requestId: out.task_id,
        statusUrl: DS_BASE + "/tasks/" + encodeURIComponent(out.task_id),
        responseUrl: null,
        cancelUrl: DS_BASE + "/tasks/" + encodeURIComponent(out.task_id) + "/cancel"
      };
    },
    parseStatus: function (json) {
      var out = (json && json.output) || {};
      var raw = out.task_status;
      var state = raw === "SUCCEEDED" ? "done"
        : (raw === "FAILED" || raw === "CANCELED" || raw === "UNKNOWN") ? "failed"
        : raw === "RUNNING" ? "running"
        : "queued";
      var st = { state: state, raw: raw || "UNKNOWN", queuePosition: null };
      if (state === "done") st.result = dashscope.parseResult(json);
      if (state === "failed") {
        st.failMessage = out.message || (json && json.message) || "";
        st.failCode = out.code || (json && json.code) || "";
      }
      return st;
    },
    parseResult: function (json) {
      var url = json && json.output && json.output.video_url;
      if (!url) throw GenError("protocol", "DashScope result carries no output.video_url.");
      return { videoUrl: url, lastFrameUrl: null, seed: null };
    },
    httpError: function (status, json) {
      var code = (json && json.code) || "";
      var detail = (json && json.message) || "";
      if (status === 401 || code === "InvalidApiKey") {
        return GenError("auth", "DashScope rejected the API key (HTTP " + status + "). Check the key in the Bailian console." +
          (detail ? " Detail: " + detail : ""), status);
      }
      if (status === 429 || /Throttling/.test(code)) {
        return GenError("rate", "DashScope rate limit hit (HTTP " + status + "). Wait a minute and try again.", status);
      }
      if (status >= 500) {
        return GenError("server", "DashScope returned a server error (HTTP " + status + "). Retrying usually clears it.", status);
      }
      if (status === 400 || status === 422) {
        return GenError("validation", "DashScope rejected the request as invalid (HTTP " + status + ")." +
          (detail ? " Detail: " + detail : ""), status);
      }
      return GenError("http", "DashScope returned HTTP " + status + "." + (detail ? " Detail: " + detail : ""), status);
    },
    cancel: async function (fetchImpl, key, ticket) {
      if (!ticket || !ticket.cancelUrl) return false;
      try {
        var res = await fetchImpl(ticket.cancelUrl, { method: "POST", headers: dashscope.authHeaders(key) });
        return !!res.ok;
      } catch (e) { return false; }
    }
  };

  // ------------------------------------------------- MiniMax Hailuo
  var MM_BASE = "https://api.minimaxi.com";

  var minimax = {
    id: "minimax",
    label: "MiniMax · Hailuo",
    labelZh: "MiniMax · 海螺",
    keyStore: "pf-studio-minimax-key",
    keyUrl: "https://platform.minimaxi.com",
    keyHint: "MiniMax API key",
    costEn: "Hailuo 2.3 ¥2.00 per 6s clip at 768P · ¥4.00 per 10s · ¥3.50 per 6s at 1080P (checked 2026-12-07). You pay MiniMax directly.",
    costZh: "海螺 2.3 768P 每条 6 秒 ¥2.00 · 10 秒 ¥4.00 · 1080P 6 秒 ¥3.50（2026-12-07 核查）。费用直接付给 MiniMax。",
    authHintEn: "MiniMax rejected the key. Check it at platform.minimaxi.com under Account → API keys, and make sure the account has balance.",
    authHintZh: "MiniMax 拒绝了这个 key。去 platform.minimaxi.com 的「账户管理 → 接口密钥」检查，并确认账号有余额。",
    canCancel: false,
    returnsLastFrame: false,
    models: {
      hailuo23: {
        id: "hailuo23",
        label: "Hailuo 2.3",
        model: "MiniMax-Hailuo-2.3",
        durations: [6, 10],
        aspects: ["16:9", "9:16", "1:1"],
        priceNote: "¥2.00 per 6s at 768P"
      },
      hailuo23fast: {
        id: "hailuo23fast",
        label: "Hailuo 2.3 Fast (i2v)",
        model: "MiniMax-Hailuo-2.3-Fast",
        i2vOnly: true,
        durations: [6, 10],
        aspects: ["16:9", "9:16", "1:1"],
        priceNote: "¥1.35 per 6s at 768P"
      }
    },
    authHeaders: function (key) {
      return { "Authorization": "Bearer " + key, "Content-Type": "application/json" };
    },
    buildSubmit: function (model, job) {
      var notes = [];
      var mode = job.imageUrl ? "i2v" : "t2v";
      var durationUsed = snapDuration(model, job.duration);
      var dn = durationNote(model, job, durationUsed);
      if (dn) notes.push(dn);
      var useModel = model.model;
      if (model.i2vOnly && mode === "t2v") {
        useModel = "MiniMax-Hailuo-2.3";
        notes.push("Hailuo 2.3 Fast is image-to-video only; this text-to-video segment runs on Hailuo 2.3.");
      }
      var aspect = job.aspect || "16:9";
      if (mode === "t2v" && aspect !== "16:9") {
        notes.push("Hailuo text-to-video has no aspect parameter and renders landscape; the " + aspect + " framing needs an image-to-video segment or a crop in editing.");
      }
      if (mode === "i2v") {
        notes.push("Hailuo image-to-video follows the first frame's aspect ratio.");
      }
      var body = {
        model: useModel,
        prompt: job.prompt,
        duration: durationUsed,
        resolution: "768P",
        prompt_optimizer: false
      };
      if (mode === "i2v") body.first_frame_image = job.imageUrl;
      return { url: MM_BASE + "/v1/video_generation", endpoint: useModel, body: body, mode: mode, durationUsed: durationUsed, notes: notes };
    },
    parseSubmit: function (json) {
      minimax.throwOnBaseResp(json);
      if (!json || !json.task_id) {
        throw GenError("protocol", "MiniMax submit response is missing task_id.");
      }
      return {
        requestId: json.task_id,
        statusUrl: MM_BASE + "/v1/query/video_generation?task_id=" + encodeURIComponent(json.task_id),
        responseUrl: null,
        cancelUrl: null
      };
    },
    parseStatus: function (json) {
      minimax.throwOnBaseResp(json);
      var raw = json && json.status;
      var state = raw === "Success" ? "done"
        : raw === "Fail" ? "failed"
        : raw === "Processing" ? "running"
        : "queued";
      var st = { state: state, raw: raw || "UNKNOWN", queuePosition: null };
      if (state === "done") {
        if (!json.file_id) throw GenError("protocol", "MiniMax reported Success without a file_id.");
        st.fileId = json.file_id;
      }
      if (state === "failed") {
        st.failMessage = (json && json.base_resp && json.base_resp.status_msg) || "";
      }
      return st;
    },
    parseResult: function (json) {
      minimax.throwOnBaseResp(json);
      var url = json && json.file && json.file.download_url;
      if (!url) throw GenError("protocol", "MiniMax file retrieve carries no file.download_url.");
      return { videoUrl: url, lastFrameUrl: null, seed: null };
    },
    fetchResult: async function (fetchImpl, key, ticket, statusJson) {
      var fileId = (statusJson && statusJson.file_id) || ticket.fileId;
      var url = MM_BASE + "/v1/files/retrieve?file_id=" + encodeURIComponent(fileId);
      var res;
      try {
        res = await fetchImpl(url, { headers: minimax.authHeaders(key) });
      } catch (e) {
        throw GenError("network", "Generation finished but the download link could not be fetched (network error). Task " + ticket.requestId + " is in your MiniMax console.");
      }
      var json = await readJson(res);
      if (!res.ok) throw minimax.httpError(res.status, json);
      return minimax.parseResult(json);
    },
    throwOnBaseResp: function (json) {
      var br = json && json.base_resp;
      if (!br || !br.status_code) return;
      var code = br.status_code;
      var msg = br.status_msg || "";
      if (code === 1004) throw GenError("auth", "MiniMax rejected the API key. Check it at platform.minimaxi.com (Account → API keys)." + (msg ? " Detail: " + msg : ""));
      if (code === 1002) throw GenError("rate", "MiniMax rate limit hit. Wait a minute and try again.");
      if (code === 1008) throw GenError("validation", "MiniMax account balance is insufficient for this generation." + (msg ? " Detail: " + msg : ""));
      if (code === 2013) throw GenError("validation", "MiniMax rejected the request as invalid." + (msg ? " Detail: " + msg : ""));
      if (code === 1026 || code === 1027) throw GenError("validation", "MiniMax flagged the content in moderation." + (msg ? " Detail: " + msg : ""));
      throw GenError("server", "MiniMax returned error " + code + "." + (msg ? " Detail: " + msg : ""));
    },
    httpError: function (status, json) {
      var detail = (json && json.base_resp && json.base_resp.status_msg) || (json && json.message) || "";
      if (status === 401 || status === 403) {
        return GenError("auth", "MiniMax rejected the API key (HTTP " + status + "). Check it at platform.minimaxi.com (Account → API keys)." +
          (detail ? " Detail: " + detail : ""), status);
      }
      if (status === 429) {
        return GenError("rate", "MiniMax rate limit hit (HTTP 429). Wait a minute and try again.", status);
      }
      if (status >= 500) {
        return GenError("server", "MiniMax returned a server error (HTTP " + status + "). Retrying usually clears it.", status);
      }
      if (status === 400 || status === 422) {
        return GenError("validation", "MiniMax rejected the request as invalid (HTTP " + status + ")." +
          (detail ? " Detail: " + detail : ""), status);
      }
      return GenError("http", "MiniMax returned HTTP " + status + "." + (detail ? " Detail: " + detail : ""), status);
    },
    cancel: async function () { return false; } // v1 has no cancel endpoint
  };

  var PROVIDERS = { fal: fal, ark: ark, dashscope: dashscope, minimax: minimax };

  function providerOf(providerId) {
    var p = PROVIDERS[providerId || "fal"];
    if (!p) throw GenError("validation", "Unknown generation provider: " + providerId);
    return p;
  }

  function modelOf(provider, modelId) {
    var m = provider.models[modelId];
    if (!m) throw GenError("validation", "Unknown generation model: " + modelId);
    return m;
  }

  // job: {prompt, aspect, duration, imageUrl?, negativePrompt?}
  // Returns {url, endpoint, body, mode, durationUsed, notes[]}.
  function buildSubmitFor(providerId, modelId, job) {
    var provider = providerOf(providerId);
    var model = modelOf(provider, modelId);
    checkJob(job);
    var out = provider.buildSubmit(model, job);
    out.providerId = provider.id;
    out.modelId = model.id;
    return out;
  }

  function defaultSleep(ms) {
    return new Promise(function (res) { setTimeout(res, ms); });
  }

  async function readJson(res) {
    try { return await res.json(); } catch (e) { return null; }
  }

  // opts: {fetchImpl, key, providerId?, modelId, job, pollMs,
  //        timeoutMs, sleep, onUpdate, maxPollFailures, now}
  // Resolves {videoUrl, lastFrameUrl, seed, requestId, endpoint,
  //           mode, durationUsed, notes, providerId, modelId}.
  // Throws GenError with .kind set.
  async function runGeneration(opts) {
    var provider = providerOf(opts.providerId);
    var fetchImpl = opts.fetchImpl;
    var key = String(opts.key || "").trim();
    if (!key) {
      throw GenError("auth", "No " + provider.label + " API key saved. Paste your own key to generate.");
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

    var submit = buildSubmitFor(provider.id, opts.modelId, opts.job);
    var res;
    try {
      res = await fetchImpl(submit.url, {
        method: "POST",
        headers: provider.authHeaders(key),
        body: JSON.stringify(submit.body)
      });
    } catch (e) {
      throw GenError("network", "Could not reach " + provider.label + " (network error). Check the connection and try again.");
    }
    var submitJson = await readJson(res);
    if (!res.ok) throw provider.httpError(res.status, submitJson);
    var ticket = provider.parseSubmit(submitJson);
    var t0 = now();
    onUpdate({ phase: "queued", requestId: ticket.requestId, cancelUrl: ticket.cancelUrl, ticket: ticket, elapsedMs: 0 });

    var failures = 0;
    var statusJson = null;
    var st = null;
    while (true) {
      await sleep(pollMs);
      var elapsed = now() - t0;
      if (elapsed > timeoutMs) {
        var te = GenError("timeout",
          "Generation is taking longer than " + Math.round(timeoutMs / 1000) +
          "s. It may still finish on " + provider.label + " — request " + ticket.requestId + " is in your provider console.");
        te.requestId = ticket.requestId;
        throw te;
      }
      var stRes;
      try {
        stRes = await fetchImpl(ticket.statusUrl, { headers: provider.authHeaders(key) });
      } catch (e) {
        failures++;
        if (failures > maxPollFailures) {
          throw GenError("network", "Lost contact with " + provider.label + " while polling. The job may still be running — request " + ticket.requestId + ".");
        }
        continue;
      }
      if (!stRes.ok) {
        if (stRes.status === 401 || stRes.status === 403) throw provider.httpError(stRes.status, await readJson(stRes));
        failures++;
        if (failures > maxPollFailures) throw provider.httpError(stRes.status, await readJson(stRes));
        continue;
      }
      failures = 0;
      statusJson = await readJson(stRes);
      st = provider.parseStatus(statusJson);
      if (st.fileId) ticket.fileId = st.fileId;
      onUpdate({
        phase: st.state, requestId: ticket.requestId, cancelUrl: ticket.cancelUrl, ticket: ticket,
        queuePosition: st.queuePosition, elapsedMs: elapsed
      });
      if (st.state === "failed") {
        throw GenError("failed", provider.label + " reported the generation as failed (request " + ticket.requestId + ")." +
          (st.failMessage ? " Detail: " + st.failMessage : " Try again, or shorten the prompt."));
      }
      if (st.state === "done") break;
    }

    var result;
    if (st.result) {
      result = st.result;
    } else if (typeof provider.fetchResult === "function") {
      result = await provider.fetchResult(fetchImpl, key, ticket, statusJson);
    } else {
      var rRes;
      try {
        rRes = await fetchImpl(ticket.responseUrl, { headers: provider.authHeaders(key) });
      } catch (e) {
        throw GenError("network", "Generation finished but the result could not be fetched (network error). Request " + ticket.requestId + " is in your provider console.");
      }
      var rJson = await readJson(rRes);
      if (!rRes.ok) throw provider.httpError(rRes.status, rJson);
      result = provider.parseResult(rJson);
    }
    return {
      videoUrl: result.videoUrl,
      lastFrameUrl: result.lastFrameUrl,
      seed: result.seed,
      requestId: ticket.requestId,
      endpoint: submit.endpoint,
      mode: submit.mode,
      durationUsed: submit.durationUsed,
      notes: submit.notes,
      providerId: provider.id,
      modelId: submit.modelId
    };
  }

  // cancelGeneration(fetchImpl, key, ticketOrUrl, providerId?)
  // Accepts the ticket object from onUpdate, or a bare cancel URL
  // (fal legacy). Best-effort: resolves false when unsupported.
  async function cancelGeneration(fetchImpl, key, ticketOrUrl, providerId) {
    var provider = PROVIDERS[providerId || "fal"] || fal;
    var ticket = (ticketOrUrl && typeof ticketOrUrl === "object")
      ? ticketOrUrl
      : { cancelUrl: ticketOrUrl || null };
    try {
      return await provider.cancel(fetchImpl, String(key || "").trim(), ticket);
    } catch (e) {
      return false;
    }
  }

  var GEN = {
    PROVIDERS: PROVIDERS,
    // fal-scoped legacy surface (existing callers/tests)
    MODELS: fal.models,
    QUEUE_BASE: FAL_QUEUE_BASE,
    GenError: GenError,
    snapDuration: snapDuration,
    buildSubmit: function (modelId, job) { return buildSubmitFor("fal", modelId, job); },
    buildSubmitFor: buildSubmitFor,
    authHeaders: fal.authHeaders,
    parseSubmit: fal.parseSubmit,
    parseStatus: fal.parseStatus,
    parseResult: fal.parseResult,
    httpError: fal.httpError,
    runGeneration: runGeneration,
    cancelGeneration: cancelGeneration
  };

  if (typeof module !== "undefined" && module.exports) module.exports = GEN;
  root.PFGenerate = GEN;
})(typeof window !== "undefined" ? window : globalThis);
