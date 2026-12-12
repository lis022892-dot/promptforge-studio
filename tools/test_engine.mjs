/* Headless engine tests: loads the shipped engine.js + generated
 * data/engine.json and asserts the product contract.
 * Run: node tools/test_engine.mjs  (exit 1 on any failure) */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const require = createRequire(import.meta.url);
const PF = require(join(root, "engine.js"));
const E = JSON.parse(readFileSync(join(root, "data", "engine.json"), "utf8"));

let pass = 0, fail = 0;
const failures = [];
function ok(cond, label) {
  if (cond) { pass++; }
  else { fail++; failures.push(label); console.error("FAIL:", label); }
}

// 1. Every track x model x aspect x duration x variant -> 18/18
const models = ["seedance", "kling", "veo", "sora", "generic"];
const aspects = ["16:9", "9:16", "1:1"];
const durations = [5, 10, 15];
const variants = ["none", "pov", "talking-head"];
let combos = 0;
for (const track of E.tracks) {
  for (const model of models) {
    for (const aspect of aspects) {
      for (const duration of durations) {
        for (const variant of variants) {
          const r = PF.build(E, {
            idea: track.examples[0], trackId: track.id, model, aspect, duration, variant
          });
          combos++;
          ok(r.lintAfter.score === 18,
            `${track.id}/${model}/${aspect}/${duration}s/${variant} lint=${r.lintAfter.score} missing=${r.lintAfter.missing.join("|")}`);
          ok(r.lintBefore.score < 18, `${track.id} raw idea should score <18, got ${r.lintBefore.score}`);
        }
      }
    }
  }
}
console.log(`track combos tested: ${combos}`);

// 2. Every genre (15) at defaults -> 18/18
for (const gname of E.genre_order) {
  const r = PF.build(E, { idea: "a quiet moment by the sea", genre: gname });
  ok(r.lintAfter.score === 18, `genre ${gname} lint=${r.lintAfter.score} missing=${r.lintAfter.missing.join("|")}`);
}

// 3. Every example idea on its own track -> 18/18 after, <18 before
for (const track of E.tracks) {
  for (const ex of track.examples) {
    const r = PF.build(E, { idea: ex, trackId: track.id });
    ok(r.lintAfter.score === 18, `example "${ex.slice(0, 40)}" lint=${r.lintAfter.score}`);
    ok(r.lintBefore.score < 18, `example raw "${ex.slice(0, 40)}" before=${r.lintBefore.score}`);
  }
}

// 4. Aspect declarations
ok(PF.build(E, { idea: "x", aspect: "9:16" }).text.includes("Vertical 9:16"), "9:16 declares vertical");
ok(PF.build(E, { idea: "x", aspect: "1:1" }).text.includes("Square 1:1"), "1:1 declares square");
ok(PF.build(E, { idea: "x", aspect: "16:9" }).text.includes("Widescreen 16:9"), "16:9 declares widescreen");

// 5. POV differs from standard and states first-person
const std = PF.build(E, { idea: "hands open a train window", trackId: "pov", variant: "none" });
const pov = PF.build(E, { idea: "hands open a train window", trackId: "pov", variant: "pov" });
ok(pov.text !== std.text, "POV output differs from standard");
ok(/first-person/i.test(pov.text), "POV states first-person");
ok(pov.text.includes("only hands or forearms"), "POV locks hands-only framing");

// 6. Dialogue appears when provided; talking-head frames the lens
const dlg = PF.build(E, {
  idea: "a reviewer tests a microphone", trackId: "talking",
  dialogue: "This mic costs less than lunch."
});
ok(dlg.text.includes('"This mic costs less than lunch."'), "dialogue line appears quoted");
ok(dlg.text.includes("lip-sync"), "dialogue marked lip-sync");
ok(dlg.text.includes("facing the camera"), "talking-head faces the lens");
ok(dlg.board.shots[1].voiceover_en === "This mic costs less than lunch.", "board voiceover carries dialogue");

// 7. Character lock + face-lock routing warnings
const lockVeo = PF.build(E, { idea: "a singer on stage", model: "veo", character: "long black ponytail, cream cardigan" });
ok(lockVeo.text.includes("@C01 identity lock"), "character lock rendered");
ok(lockVeo.text.includes("Reference scope:"), "reference scope rendered with character");
ok(lockVeo.warnings.some(w => /face-lock/i.test(w) && /Seedance/.test(w)), "Veo + face-lock routes to Seedance");
const lockSora = PF.build(E, { idea: "a singer on stage", model: "sora", character: "long black ponytail" });
ok(lockSora.warnings.some(w => /face-lock/i.test(w)), "Sora + face-lock warns");
const lockSeed = PF.build(E, { idea: "a singer on stage", model: "seedance", character: "long black ponytail" });
ok(!lockSeed.warnings.some(w => /face-lock/i.test(w)), "Seedance + face-lock does not warn");
ok(lockSeed.warnings.some(w => /@Image 1/.test(w)), "Seedance reminds @Image role syntax when references mentioned");

// 8. Dialect duration / aspect / char-cap warnings
ok(PF.build(E, { idea: "x", model: "veo", duration: 10 }).warnings.some(w => /exceeds the 8s single-generation maximum/.test(w)), "Veo 10s exceeds 8s maximum (Python parity: max check fires first)");
ok(PF.build(E, { idea: "x", model: "veo", duration: 5 }).warnings.some(w => /nearest allowed is 4s|nearest allowed is 6s/.test(w)), "Veo 5s suggests nearest");
ok(PF.build(E, { idea: "x", model: "sora", duration: 15 }).warnings.some(w => /4s\/8s\/12s\/16s\/20s/.test(w)), "Sora 15s warns");
ok(PF.build(E, { idea: "x", model: "veo", aspect: "1:1" }).warnings.some(w => /not supported/.test(w)), "Veo 1:1 unsupported warns");
ok(PF.build(E, { idea: "x", model: "kling", duration: 15 }).warnings.every(w => !/exceeds/.test(w)), "Kling 15s within limit");
const longIdea = "a very long idea ".repeat(200);
ok(PF.build(E, { idea: longIdea, model: "kling" }).warnings.some(w => /2,500|2500/.test(w)), "Kling char cap warns on long prompt");
ok(PF.build(E, { idea: "x", model: "generic" }).warnings.length === 0, "generic model has no warnings");

// 9. Separate negative field for Kling/Veo only
const kling = PF.build(E, { idea: "a watch on a bench", model: "kling" });
ok(typeof kling.negativeField === "string" && kling.negativeField.includes("watermark"), "Kling negative field produced");
ok(kling.warnings.some(w => /negative_prompt/.test(w)), "Kling warns to move negatives to field");
ok(PF.build(E, { idea: "x", model: "seedance" }).negativeField === null, "Seedance has no separate negative field");

// 10. Light list before imperfection list (shot-card discipline)
const anyOut = PF.build(E, { idea: "a cook lifts a lid", trackId: "food" }).text;
ok(anyOut.indexOf("Light list:") >= 0 && anyOut.indexOf("Light list:") < anyOut.indexOf("Imperfection list:"),
  "light list precedes imperfection list");

// 11. Storyboard board shape + snapshot/state chain
const board = PF.build(E, { idea: "a boy rides a bicycle along the sea", trackId: "healing", duration: 10 }).board;
ok(board.shots.length === 3, "board has 3 shots");
ok(board.shots[0].start_snapshot_id === "SNAP-00" && board.shots[2].end_snapshot_id === "SNAP-03", "snapshot ids SNAP-00..03");
for (let i = 1; i < 3; i++) {
  ok(board.shots[i].start_snapshot_id === board.shots[i - 1].end_snapshot_id, `snapshot chain link ${i}`);
  ok(JSON.stringify(board.shots[i].start_state) === JSON.stringify(board.shots[i - 1].end_state), `state chain link ${i}`);
}
ok(board.shots.every(s => s.cut_point.progress_pct >= 33 && s.cut_point.progress_pct <= 50), "cut points inside the 33-50% window");
ok(board.shots.every(s => s.cut_point.action_overlap_pct >= 60 && s.cut_point.action_overlap_pct <= 80), "action overlap 60-80%");
ok(board.grammar.problems.length === 0, "grammar v2 validation clean: " + board.grammar.problems.join("; "));
ok(board.axis.travel_direction === "left to right", "axis declared");
ok(board.shots.map(s => s.shot_size).join(",") === "WS,MCU,CU", "tightening size arc WS->MCU->CU");
ok(board.shots[2].is_beauty_closeup === true, "beauty close-up on the peak beat");
ok(board.shots[1].transition_in.type === "j_cut", "seam 1->2 is a J-cut");
ok(board.shots.every(s => s.cut_reason && s.verb_task && s.move_spec.move), "every shot motivated with a sealed move");
ok(Math.abs(board.shots.reduce((a, s) => a + s.seconds, 0) - board.total_seconds) < 0.11, "durations sum to total");
ok(board.shots[2].seconds > board.shots[0].seconds, "payoff held longer than hook (energy curve)");
ok(board.assets.map(a => a.id).join(",") === "C01,S01,P01", "assets C01/S01/P01");
ok(board.tail_frame.snapshot_id === "SNAP-03", "tail frame snapshot");
ok(board.shots[0].restrictions.includes("no slow fade-in — the first frame must already read"), "Hook restriction present");
ok(board.aspect_ratio === "16:9" && board.platform === "youtube", "16:9 maps to youtube platform");
ok(PF.build(E, { idea: "x", aspect: "9:16" }).board.platform === "tiktok", "9:16 maps to tiktok platform");

// 12. Determinism + truncation parity with core._truncate_words
const a = PF.build(E, { idea: "a cat sleeps in a sun patch", trackId: "healing" }).text;
const b = PF.build(E, { idea: "a cat sleeps in a sun patch", trackId: "healing" }).text;
ok(a === b, "build is deterministic");
ok(PF.truncateWords("a brave little lamb walks across the wide green meadow toward the river", 60) ===
   "a brave little lamb walks across the wide green meadow…", "word-boundary truncation");
ok(PF.truncateWords("short title", 60) === "short title", "short title unchanged");
const cjk = PF.truncateWords("小男孩骑着自行车带着小女孩沿着海边慢慢骑行，海风吹过他们的头发和衣角，远处有灯塔和归航的渔船，夕阳把海面染成金色，海鸥在头顶盘旋，车轮碾过细沙发出轻响", 60);
ok(cjk.endsWith("…") && cjk.length <= 61, "CJK truncation hard-cuts with ellipsis");

// 13. Lint port sanity: filler words fail, JSON prompts flatten
ok(PF.lintPrompt(E, "an epic stunning masterpiece, cinematic 8k").checks
  .find(c => c.name === "no empty aesthetic filler words").ok === false, "filler words fail lint");
const jsonPrompt = JSON.stringify({ genre: "epic", shot: { camera: "simulated IMAX film camera + Panavision C-series lens (35mm focal, f/4 aperture)" } });
ok(PF.lintPrompt(E, jsonPrompt).checks.find(c => c.name === "real camera body named").ok, "JSON prompt flattens for lint");

// 14. Share text shape
const st = PF.shareText(E, { idea: "a cat sleeps in a sun patch", trackId: "healing", model: "seedance", aspect: "16:9", duration: 10 }, 1, 18);
ok(st.includes("1 → 18/18") && st.includes("promptforge-studio"), "share text carries score + link");

// --- continuation segments (v1.4.1) ---
{
  const seg1 = PF.build(E, { idea: "a boy rides a bicycle carrying a girl along the sea", trackId: "healing", model: "seedance", aspect: "16:9", duration: 10, character: "long black ponytail, cream cardigan" });
  const seg2 = PF.build(E, { idea: "they stop at a small seaside café", trackId: "healing", model: "seedance", aspect: "16:9", duration: 15, prevBoard: seg1.board });
  ok(seg2.board.shots[0].start_snapshot_id === "SNAP-03" && seg2.board.shots[2].end_snapshot_id === "SNAP-06", "continuation: SNAP numbering continues");
  ok(JSON.stringify(seg2.board.shots[0].start_state) === JSON.stringify(seg1.board.shots[2].end_state), "continuation: start state equals prev end state");
  ok((seg2.board.grammar.continuation_problems || []).length === 0, "continuation: contract clean");
  ok(seg2.board.grammar.problems.length === 0, "continuation: grammar clean");
  ok(seg2.board.continuity.segment_index === 2, "continuation: segment index 2");
  ok(seg2.text.includes("SNAP-03") && seg2.text.includes("previous segment"), "continuation: prompt opens on inherited snapshot");
  ok(seg2.lintAfter.score === 18, "continuation: prompt still 18/18");
  ok(seg2.text.includes("cream cardigan"), "continuation: character lock carried");
  ok(JSON.stringify(seg2.board.axis) === JSON.stringify(seg1.board.axis), "continuation: axis inherited");
  ok(seg2.board.shots[0].transition_in.type === "j_cut", "continuation: first transition is J-cut");
  const seg3 = PF.build(E, { idea: "the light turns golden as they reach the pier", trackId: "healing", model: "seedance", aspect: "16:9", duration: 15, prevBoard: seg2.board, timeSkip: true });
  ok(seg3.board.shots[0].start_snapshot_id === "SNAP-06" && seg3.board.shots[2].end_snapshot_id === "SNAP-09", "continuation: third segment SNAP-06->09");
  ok(seg3.board.shots[0].transition_in.type === "dissolve", "continuation: time-skip enters on dissolve");
  ok(PF.continuationSuggestions(E, seg1.board).length === 3, "continuation: suggestions exist");
  // No character field filled: the lock must still carry segment 1's identity
  const bare1 = PF.build(E, { idea: "a boy rides a bicycle carrying a girl along the sea in Japan", trackId: "healing", model: "generic", aspect: "16:9", duration: 15 });
  const bare2 = PF.build(E, { idea: "they stop at a seaside cafe and share a drink", trackId: "healing", model: "generic", aspect: "16:9", duration: 15, prevBoard: bare1.board });
  ok(bare2.board.studio.character_lock === bare1.board.studio.character_lock && bare2.board.studio.character_lock.length > 0, "continuation: bare character lock inherited verbatim");
  ok(bare2.text.includes("@C01 identity lock") && bare2.text.includes("bicycle"), "continuation: prompt names the inherited character, not a new one");
  ok(bare2.text.includes("Reference frame:") && bare2.text.includes("SNAP-03"), "continuation: prompt demands tail-frame image input");
  ok(JSON.stringify(bare2.board.lights) === JSON.stringify(bare1.board.lights), "continuation: light list inherited verbatim");
  ok((bare2.board.grammar.continuation_problems || []).length === 0, "continuation: bare seam contract clean");
  ok(bare2.lintAfter.score === 18, "continuation: bare prompt still 18/18");
  const bareSkip = PF.build(E, { idea: "evening, the same two at the pier", trackId: "healing", model: "generic", aspect: "16:9", duration: 15, prevBoard: bare2.board, timeSkip: true });
  ok(bareSkip.board.lights.key === bare2.board.lights.key, "continuation: time skip keeps key light direction");
  ok((bareSkip.board.grammar.continuation_problems || []).length === 0, "continuation: time-skip seam contract clean");
  ok(seg1.board.total_seconds + seg2.board.total_seconds + seg3.board.total_seconds === 40, "continuation: film total 40s across segments");
}


// ---- generator handoff plan ----
{
  const one = PF.handoffPlan("seedance", 1);
  ok(one.sites.length === 1 && one.sites[0].id === "jimeng", "seedance hands off to Jimeng");
  ok(one.steps.join(",") === "genFirst,genMore", "single segment steps");
  ok(one.multi === false, "single segment not multi");
  const three = PF.handoffPlan("kling", 3);
  ok(three.sites[0].id === "kling", "kling hands off to Kling");
  ok(three.steps.join(",") === "genFirst,saveFrame,genNext,stitch", "multi segment steps");
  ok(three.multi === true, "multi flag");
  const gen = PF.handoffPlan("generic", 2);
  ok(gen.sites.length === 5, "generic offers all five sites");
  ok(gen.sites.some(s => s.id === "vidu"), "generic includes the Vidu copy-and-open route");
  const unk = PF.handoffPlan("nope", 1);
  ok(unk.sites.length === 5, "unknown model falls back to generic sites");
  for (const m of ["seedance", "kling", "veo", "sora", "generic"]) {
    for (const s of PF.handoffPlan(m, 1).sites) ok(/^https:\/\//.test(s.url), m + " site url is https: " + s.id);
  }
}

// ---- v1.5: prop state chain, asset_refs consistency, force sequence ----
{
  // Prop chain: carried shot to shot, cut contract agrees, grammar clean
  const mug = PF.build(E, {
    idea: "two people sit across a small cafe table talking in morning window light",
    trackId: "healing", genre: "romance", model: "seedance", aspect: "16:9", duration: 15,
    prop: "red mug on the table corner, handle toward her", propFixed: true
  });
  ok(mug.lintAfter.score === 18, "mug: fixed-prop prompt still 18/18, missing=" + mug.lintAfter.missing.join("|"));
  ok(mug.board.grammar.problems.length === 0, "mug: grammar clean incl. prop+asset checks: " + mug.board.grammar.problems.join("; "));
  ok(mug.board.prop_lock.fixed === true && mug.board.prop_lock.label.includes("red mug"), "mug: prop lock recorded");
  for (let i = 1; i < 3; i++) {
    ok(JSON.stringify(mug.board.shots[i].start_prop_state) === JSON.stringify(mug.board.shots[i - 1].end_prop_state), `mug: prop chain link ${i}`);
  }
  ok(mug.board.shots.every(s => JSON.stringify(s.start_prop_state) === JSON.stringify(mug.board.shots[0].start_prop_state)), "mug: fixed prop holds one state all film");
  ok(mug.board.shots.every(s => s.start_prop_state.holder.startsWith("none")), "mug: prop never held");
  ok(mug.board.shots.every(s => s.visual_prompt.includes("Prop lock @P01") && s.visual_prompt.includes("red mug")), "mug: every shot prompt carries the prop lock line");
  ok(mug.text.includes("Prop lock @P01") && mug.text.includes("fixed at its anchor"), "mug: main prompt carries the fixed prop lock");
  ok(mug.board.shots.every(s => JSON.stringify(s.cut_point.prop_state) === JSON.stringify(s.end_prop_state)), "mug: cut contract carries the chained prop state");
  // The mug-sample bug class: shot 2 must reference P01
  ok(mug.board.shots.every(s => s.asset_refs.includes("P01")), "mug: every shot references P01 (shot-2 bug class closed)");
  ok(mug.board.shots.every(s => ["C01", "S01", "P01"].every(id => s.asset_refs.includes(id))), "mug: every shot references C01/S01/P01");
  ok(PF.validateAssetRefs(mug.board).length === 0, "mug: asset_refs validation clean");

  // Engaged arc: picked up on camera, set back down on camera
  const eng = PF.build(E, { idea: "a cook lifts a lid off a steaming pot", trackId: "food", duration: 10 });
  ok(eng.board.shots[0].end_prop_state.holder.startsWith("none"), "engaged: hook leaves prop resting");
  ok(eng.board.shots[1].end_prop_state.holder === "C01", "engaged: turn picks the prop up");
  ok(eng.board.shots[1].prop_action.includes("hand closes"), "engaged: pickup is a declared on-screen action");
  ok(eng.board.shots[2].end_prop_state.holder.startsWith("none"), "engaged: payoff sets the prop back down");
  ok(eng.board.shots[2].prop_action.includes("set back down"), "engaged: set-down is a declared on-screen action");
  ok(eng.board.grammar.problems.length === 0, "engaged: grammar clean: " + eng.board.grammar.problems.join("; "));
  ok(eng.board.shots[1].visual_prompt.includes("rests at its anchor"), "engaged: pickup shot opens on the resting prop");
  ok(eng.board.shots[2].visual_prompt.includes("stays in C01's hand"), "engaged: held shot prompt locks grip");
  ok(eng.text.includes("one prop, one anchor"), "engaged: main prompt carries film prop lock");
  ok(eng.lintAfter.score === 18, "engaged: still 18/18");

  // Validators catch the bug classes on mutated boards
  const tele = JSON.parse(JSON.stringify(eng.board));
  tele.shots[1].start_prop_state.position = "on the far shelf";
  ok(PF.validateGrammar(tele).some(p => /prop state changes across the cut/.test(p)), "validator: prop teleport across cut caught");
  const silent = JSON.parse(JSON.stringify(eng.board));
  silent.shots[1].prop_action = "none — nothing happens";
  ok(PF.validateGrammar(silent).some(p => /no on-screen prop action/.test(p)), "validator: silent in-shot prop change caught");
  const movedFixed = JSON.parse(JSON.stringify(mug.board));
  movedFixed.shots[2].start_prop_state = JSON.parse(JSON.stringify(movedFixed.shots[2].start_prop_state));
  movedFixed.shots[2].start_prop_state.condition = "half empty";
  movedFixed.shots[2].end_prop_state = JSON.parse(JSON.stringify(movedFixed.shots[2].start_prop_state));
  movedFixed.shots[2].cut_point.prop_state = JSON.parse(JSON.stringify(movedFixed.shots[2].end_prop_state));
  ok(PF.validateGrammar(movedFixed).some(p => /fixed prop moved/.test(p)), "validator: moved fixed prop caught");
  const missingRef = JSON.parse(JSON.stringify(mug.board));
  missingRef.shots[1].asset_refs = ["C01", "S01"];
  ok(PF.validateAssetRefs(missingRef).some(p => /asset_refs misses P01/.test(p)), "validator: missing P01 ref caught (mug bug)");
  ok(PF.validateGrammar(missingRef).some(p => /asset_refs misses P01/.test(p)), "validator: grammar surfaces missing P01 ref");
  const unknownRef = JSON.parse(JSON.stringify(mug.board));
  unknownRef.shots[0].asset_refs = ["C01", "S01", "P01", "X99"];
  ok(PF.validateAssetRefs(unknownRef).some(p => /unknown asset X99/.test(p)), "validator: unknown asset ref caught");
  ok(PF.namedAssetIds(mug.board.shots[1]).join(",") === "C01,S01,P01", "namedAssetIds: shot 2 names all three assets");

  // Continuation: prop chain + lock + signature cross the segment seam
  const mug2 = PF.build(E, {
    idea: "she finally reaches for the mug but stops, smiling", trackId: "healing",
    model: "seedance", aspect: "16:9", duration: 15, prevBoard: mug.board
  });
  ok(JSON.stringify(mug2.board.shots[0].start_prop_state) === JSON.stringify(mug.board.shots[2].end_prop_state), "mug cont: prop state crosses the segment seam");
  ok(mug2.board.prop_lock.label === mug.board.prop_lock.label && mug2.board.prop_lock.fixed === true, "mug cont: prop lock inherited verbatim");
  ok((mug2.board.grammar.continuation_problems || []).length === 0, "mug cont: seam contract clean incl. prop");
  ok(mug2.lintAfter.score === 18, "mug cont: still 18/18");
  const badCont = JSON.parse(JSON.stringify(mug2.board));
  badCont.shots[0].start_prop_state.position = "in her hand already";
  ok(PF.validateContinuation(mug.board, badCont).some(p => /prop state teleports/.test(p)), "validator: segment-seam prop teleport caught");

  // Force sequence: default, presets, custom, signature validation
  const gnd = PF.build(E, { idea: "a swordsman draws in the rain", trackId: "film", duration: 10 });
  ok(gnd.text.includes("force sequence: ground first: feet -> hips -> torso -> limbs"), "force: default ground-first in prompt");
  ok(gnd.board.action_signature.force_sequence === PF.forcePresets.ground, "force: board carries default signature");
  ok(gnd.board.shots.every(s => s.visual_prompt.includes("Action signature:")), "force: every shot prompt carries the signature");
  const wrist = PF.build(E, { idea: "a swordsman draws in the rain", trackId: "film", duration: 10, forceSequence: "wrist" });
  ok(wrist.text.includes("force sequence: wrist first"), "force: wrist-first override in prompt");
  ok(!wrist.text.includes("feet -> hips"), "force: wrist override replaces ground sequence");
  ok(wrist.lintAfter.score === 18, "force: wrist prompt still 18/18");
  const custom = PF.build(E, { idea: "a dancer spins", trackId: "healing", forceSequence: "custom", forceSequenceText: "toes first: toes -> ankles -> knees -> spine; the spin starts at the floor contact" });
  ok(custom.text.includes("toes first"), "force: custom sequence text used");
  ok(custom.lintAfter.score === 18, "force: custom prompt still 18/18");
  for (const fs of ["ground", "wrist", "breath", "hips"]) {
    const r = PF.build(E, { idea: "a quiet moment by the sea", forceSequence: fs });
    ok(r.lintAfter.score === 18, `force: preset ${fs} lint 18/18`);
    ok(r.text.includes(PF.forcePresets[fs].slice(0, 24)), `force: preset ${fs} text present`);
  }
  let threw = false;
  try { PF.makeActionSignature({ bogus_field: "x" }); } catch (e) { threw = /unknown action-signature field/.test(e.message); }
  ok(threw, "force: unknown signature field rejected");
  threw = false;
  try { PF.makeActionSignature({ force_sequence: "  " }); } catch (e) { threw = /non-empty/.test(e.message); }
  ok(threw, "force: empty signature value rejected");
  const sig = PF.makeActionSignature({ dominant_side: "left side leads" });
  ok(sig.dominant_side === "left side leads" && sig.force_sequence === PF.forcePresets.ground, "force: partial override keeps other defaults");
  // Signature crosses the segment seam verbatim
  const wrist2 = PF.build(E, { idea: "the opponent answers", trackId: "film", duration: 15, prevBoard: wrist.board, forceSequence: "ground" });
  ok(wrist2.board.action_signature.force_sequence === PF.forcePresets.wrist, "force: continuation inherits wrist signature over the new selection");
  ok((wrist2.board.grammar.continuation_problems || []).length === 0, "force: signature seam contract clean");
}

// ---- dance track ---------------------------------------------------------
PF.ensureDance(E);
PF.ensureDance(E);
ok(E.tracks.filter(t => t.id === "dance").length === 1, "dance: ensureDance idempotent, one dance track");
ok(E.tracks.length === 13, "dance: 13th track registered (12 data tracks + dance)");
ok(!!E.genres.dance && E.genres.dance.beauty === true, "dance: beauty-tier genre pack");
ok(!!E.shotcard.genre_rigs.dance, "dance: light rig registered");

const danceIdea = "an elegant woman dancing ballet-modern in a sunlit studio";
for (const styleId of Object.keys(PF.danceStyles)) {
  for (const tempoId of Object.keys(PF.danceTempos)) {
    const r = PF.build(E, { idea: danceIdea, trackId: "dance", genre: "dance", model: "seedance", aspect: "9:16", duration: 15, danceStyle: styleId, tempo: tempoId });
    const tag = `dance ${styleId}/${tempoId}`;
    ok(r.lintAfter.score === 18, `${tag}: lint 18/18 (got ${r.lintAfter.score})`);
    ok(r.board.grammar.problems.length === 0, `${tag}: grammar clean (${r.board.grammar.problems.join(" | ")})`);
    ok(r.board.dance.style === styleId && r.board.dance.tempo === tempoId, `${tag}: board records style+tempo`);
    ok(r.board.shots.every((s, i) => s.choreography && s.choreography.bar === i + 1 && s.choreography.phrase), `${tag}: choreography phrases, bars 1-3`);
    ok(r.board.shots.every(s => s.cut_point.musical_accent && Math.abs(s.cut_point.musical_accent.time_s - s.end) < 0.05), `${tag}: every cut lands on its musical accent`);
    ok(r.board.shots.every(s => s.cut_reason === "rhythm"), `${tag}: cuts motivated by rhythm`);
    const peak = r.board.shots.reduce((a, b) => b.energy > a.energy ? b : a);
    ok(/accent/i.test(peak.camera_move), `${tag}: peak camera lands on the accent`);
    ok(/slow orbit/.test(r.board.shots[0].camera_move) && /low tracking/.test(r.board.shots[1].camera_move), `${tag}: dance camera grammar (orbit -> low tracking)`);
    ok(r.text.includes("Costume in motion:") && r.text.includes("Dance mechanics:"), `${tag}: costume-motion + mechanics lines in prompt`);
    ok(r.text.includes("no extra limbs") && r.text.includes("no acne"), `${tag}: mechanics + beauty-skin guardrails present`);
    ok(r.text.includes(PF.danceStyles[styleId].label_en), `${tag}: style named in prompt`);
    ok(!r.text.includes("No score"), `${tag}: dance audio keeps the music (no 'No score')`);
    ok(r.board.shots.every(s => s.visual_prompt.includes("Choreography (bar")), `${tag}: shot prompts carry choreography`);
    ok(r.board.shots.every(s => s.asset_refs.includes("P01")), `${tag}: asset_refs still consistent`);
  }
}

const dflt = PF.build(E, { idea: danceIdea, trackId: "dance", genre: "dance", model: "seedance", aspect: "16:9", duration: 20 });
ok(dflt.board.dance.style === "ballet" && dflt.board.dance.tempo === "slow", "dance: defaults ballet-modern + slow");
ok(/hips first/.test(dflt.board.action_signature.force_sequence), "dance: signature is hips-led");
ok(/ball of the foot/.test(dflt.text) || /ball of the supporting foot/.test(dflt.text), "dance: turns on the ball of the foot");
ok(dflt.board.music_direction.includes("piano"), "dance: music direction follows the style");
const kpop = PF.build(E, { idea: danceIdea, trackId: "dance", genre: "dance", model: "kling", aspect: "9:16", duration: 10, danceStyle: "kpop" });
ok(kpop.board.dance.tempo === "fast", "dance: kpop defaults to fast tempo");
ok(kpop.lintAfter.score === 18, "dance: kpop/kling lint 18/18");

// Force-sequence override still works on top of the dance signature
const wristDance = PF.build(E, { idea: danceIdea, trackId: "dance", genre: "dance", model: "seedance", aspect: "16:9", duration: 15, forceSequence: "wrist" });
ok(wristDance.board.action_signature.force_sequence === PF.forcePresets.wrist, "dance: wrist override replaces force sequence");
ok(/hips/.test(wristDance.board.action_signature.centre_of_gravity), "dance: rest of dance signature survives the override");
ok(wristDance.lintAfter.score === 18, "dance: wrist override lint 18/18");

// Validator catches broken dance grammar
const dbase = PF.build(E, { idea: danceIdea, trackId: "dance", genre: "dance", model: "seedance", aspect: "16:9", duration: 15 }).board;
const offAccent = JSON.parse(JSON.stringify(dbase));
offAccent.shots[0].cut_point.musical_accent.time_s += 0.4;
ok(PF.validateGrammar(offAccent).some(p => /misses the musical accent/.test(p)), "dance validator: off-accent cut caught");
const noChoreo = JSON.parse(JSON.stringify(dbase));
delete noChoreo.shots[1].choreography;
ok(PF.validateGrammar(noChoreo).some(p => /no choreography phrase/.test(p)), "dance validator: missing choreography caught");
const barJump = JSON.parse(JSON.stringify(dbase));
barJump.shots[2].choreography.bar = 5;
ok(PF.validateGrammar(barJump).some(p => /bars do not advance/.test(p)), "dance validator: bar jump caught");
const flatCam = JSON.parse(JSON.stringify(dbase));
flatCam.shots[2].camera_move = "locked wide, held";
ok(PF.validateGrammar(flatCam).some(p => /does not land on the accent/.test(p)), "dance validator: peak camera off-accent caught");

// Dance continuation: style/tempo/bars inherit, count continues
const dseg1 = PF.build(E, { idea: danceIdea, trackId: "dance", genre: "dance", model: "seedance", aspect: "16:9", duration: 15, danceStyle: "classical", tempo: "mid" });
const dseg2 = PF.build(E, { idea: "the sleeves circle wider as the music opens up", trackId: "dance", genre: "dance", model: "seedance", aspect: "16:9", duration: 15, danceStyle: "latin", tempo: "fast", prevBoard: dseg1.board });
ok(dseg2.board.dance.style === "classical" && dseg2.board.dance.tempo === "mid", "dance continuation: style+tempo inherited over new selection");
ok(dseg2.board.shots.map(s => s.choreography.bar).join(",") === "4,5,6", "dance continuation: bars continue 4-6");
ok((dseg2.board.grammar.continuation_problems || []).length === 0, "dance continuation: seam clean");
ok(dseg2.lintAfter.score === 18, "dance continuation: lint 18/18");
const badBar = JSON.parse(JSON.stringify(dseg2.board));
badBar.shots[0].choreography.bar = 1;
ok(PF.validateContinuation(dseg1.board, badBar).some(p => /bars break across the seam/.test(p)), "dance validator: seam bar break caught");

// Prop chain still holds under dance
const rose = PF.build(E, { idea: danceIdea, trackId: "dance", genre: "dance", model: "seedance", aspect: "16:9", duration: 15, prop: "a single rose on the studio floor", propFixed: true });
ok(rose.board.grammar.problems.length === 0, "dance+prop: grammar clean");
ok(rose.text.includes("single rose"), "dance+prop: prop lock line present");
ok(rose.lintAfter.score === 18, "dance+prop: lint 18/18");

// Non-dance builds stay untouched
const plain = PF.build(E, { idea: "a quiet morning", trackId: "healing", genre: "romance", model: "seedance", aspect: "16:9", duration: 10 });
ok(!plain.board.dance && plain.board.shots.every(s => !s.choreography), "dance: non-dance boards carry no dance fields");
ok(plain.text.includes("No score"), "dance: non-dance audio line unchanged");

// ---- generation adapter (fal queue, mock-tested: no real key) ----
const GEN = require(join(root, "generate.js"));

function fakeRes(status, json) {
  return { ok: status >= 200 && status < 300, status, json: async () => json };
}

async function genTests() {
  // Request shaping: seedance t2v
  const s1 = GEN.buildSubmit("seedance", { prompt: "a cat by the sea", aspect: "9:16", duration: 15 });
  ok(s1.url === "https://queue.fal.run/bytedance/seedance-2.5/flash/text-to-video", "gen: seedance t2v endpoint");
  ok(s1.mode === "t2v" && s1.body.prompt === "a cat by the sea", "gen: seedance t2v prompt");
  ok(s1.body.duration === "15" && s1.body.aspect_ratio === "9:16", "gen: seedance duration/aspect as documented strings");
  ok(s1.body.return_last_frame === true && s1.body.resolution === "720p" && s1.body.output_format === "mp4", "gen: seedance asks for last frame (continuation chain)");
  ok(!("image_url" in s1.body), "gen: t2v carries no image_url");
  // seedance i2v
  const s2 = GEN.buildSubmit("seedance", { prompt: "she smiles", aspect: "16:9", duration: 10, imageUrl: "https://example.com/frame.jpg" });
  ok(s2.url.endsWith("/image-to-video") && s2.mode === "i2v", "gen: seedance i2v endpoint");
  ok(s2.body.image_url === "https://example.com/frame.jpg" && !("aspect_ratio" in s2.body), "gen: seedance i2v image_url, aspect follows the frame");
  // duration clamping + notes
  ok(GEN.snapDuration(GEN.MODELS.seedance, 3) === 4 && GEN.snapDuration(GEN.MODELS.seedance, 45) === 30, "gen: seedance duration clamped 4-30");
  ok(GEN.snapDuration(GEN.MODELS.kling, 15) === 10 && GEN.snapDuration(GEN.MODELS.kling, 7) === 5 && GEN.snapDuration(GEN.MODELS.kling, 8) === 10, "gen: kling duration snapped to 5/10");
  const k1 = GEN.buildSubmit("kling", { prompt: "a watch on a bench", aspect: "1:1", duration: 15, negativePrompt: "logos, watermark" });
  ok(k1.url === "https://queue.fal.run/fal-ai/kling-video/v2.5-turbo/pro/text-to-video", "gen: kling t2v endpoint");
  ok(k1.body.duration === "10" && k1.durationUsed === 10, "gen: kling 15s renders as 10s");
  ok(k1.notes.some(n => /render as 10s/.test(n)), "gen: kling duration snap is surfaced as a note");
  ok(k1.body.negative_prompt === "logos, watermark" && k1.body.aspect_ratio === "1:1", "gen: kling negative field + aspect passed");
  const k2 = GEN.buildSubmit("kling", { prompt: "waves", aspect: "16:9", duration: 5, imageUrl: "data:image/jpeg;base64,AAAA" });
  ok(k2.mode === "i2v" && k2.body.image_url.startsWith("data:"), "gen: kling i2v accepts data-URI frame");
  ok(k2.body.negative_prompt === "blur, distort, and low quality", "gen: kling default negative prompt");
  let threw = false;
  try { GEN.buildSubmit("seedance", { prompt: "  " }); } catch (e) { threw = e.kind === "validation"; }
  ok(threw, "gen: empty prompt rejected before any network call");
  threw = false;
  try { GEN.buildSubmit("nope", { prompt: "x" }); } catch (e) { threw = e.kind === "validation"; }
  ok(threw, "gen: unknown model rejected");
  ok(GEN.authHeaders("abc").Authorization === "Key abc", "gen: auth header uses Key prefix, not Bearer");

  // Parsing
  const ticket = GEN.parseSubmit({ request_id: "r1", status_url: "https://queue.fal.run/x/requests/r1/status", response_url: "https://queue.fal.run/x/requests/r1", cancel_url: "https://queue.fal.run/x/requests/r1/cancel" });
  ok(ticket.requestId === "r1" && ticket.cancelUrl.endsWith("/cancel"), "gen: submit parsed");
  threw = false;
  try { GEN.parseSubmit({ request_id: "r1" }); } catch (e) { threw = e.kind === "protocol"; }
  ok(threw, "gen: malformed submit rejected");
  ok(GEN.parseStatus({ status: "IN_QUEUE", queue_position: 3 }).state === "queued", "gen: IN_QUEUE -> queued");
  ok(GEN.parseStatus({ status: "IN_QUEUE", queue_position: 3 }).queuePosition === 3, "gen: queue position surfaced");
  ok(GEN.parseStatus({ status: "IN_PROGRESS" }).state === "running", "gen: IN_PROGRESS -> running");
  ok(GEN.parseStatus({ status: "COMPLETED" }).state === "done", "gen: COMPLETED -> done");
  ok(GEN.parseStatus({ status: "FAILED" }).state === "failed", "gen: FAILED -> failed");
  const parsed = GEN.parseResult({ video: { url: "https://v.example/out.mp4" }, seed: 42, last_frame: { url: "https://v.example/last.jpg" } });
  ok(parsed.videoUrl.endsWith("out.mp4") && parsed.lastFrameUrl.endsWith("last.jpg") && parsed.seed === 42, "gen: result parsed with last frame");
  threw = false;
  try { GEN.parseResult({ seed: 1 }); } catch (e) { threw = e.kind === "protocol"; }
  ok(threw, "gen: result without video rejected");
  ok(GEN.httpError(401, { detail: "bad key" }).kind === "auth", "gen: 401 -> auth error");
  ok(GEN.httpError(422, { detail: [{ msg: "prompt too long" }] }).kind === "validation", "gen: 422 -> validation error");
  ok(/prompt too long/.test(GEN.httpError(422, { detail: [{ msg: "prompt too long" }] }).message), "gen: 422 detail surfaced");
  ok(GEN.httpError(429, null).kind === "rate", "gen: 429 -> rate error");
  ok(GEN.httpError(503, null).kind === "server", "gen: 503 -> server error");

  // Full mocked run: submit -> queued -> running -> done -> result
  const calls = [];
  let polls = 0;
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    if (init && init.method === "POST") {
      return fakeRes(200, { request_id: "req-9", status_url: "https://queue.fal.run/m/requests/req-9/status", response_url: "https://queue.fal.run/m/requests/req-9", cancel_url: "https://queue.fal.run/m/requests/req-9/cancel" });
    }
    if (url.endsWith("/status")) {
      polls++;
      if (polls === 1) return fakeRes(200, { status: "IN_QUEUE", queue_position: 2 });
      if (polls === 2) return fakeRes(200, { status: "IN_PROGRESS" });
      return fakeRes(200, { status: "COMPLETED" });
    }
    return fakeRes(200, { video: { url: "https://v.example/final.mp4" }, seed: 7, last_frame: { url: "https://v.example/final.jpg" } });
  };
  const phases = [];
  const out = await GEN.runGeneration({
    fetchImpl: fakeFetch, key: "test-key", modelId: "seedance",
    job: { prompt: "a cat by the sea", aspect: "16:9", duration: 10 },
    pollMs: 1, sleep: async () => {}, onUpdate: u => phases.push(u.phase)
  });
  ok(out.videoUrl === "https://v.example/final.mp4" && out.lastFrameUrl === "https://v.example/final.jpg", "gen: mocked run returns video + last frame");
  ok(out.requestId === "req-9" && out.mode === "t2v" && out.durationUsed === 10, "gen: mocked run metadata");
  ok(phases.join(",") === "queued,queued,running,done", "gen: phases reported in order: " + phases.join(","));
  ok(calls[0].init.headers.Authorization === "Key test-key", "gen: submit carries the user's key header");
  ok(JSON.parse(calls[0].init.body).prompt === "a cat by the sea", "gen: submit body carries the prompt");
  ok(calls.filter(c => c.url.endsWith("/status")).every(c => c.init.headers.Authorization === "Key test-key"), "gen: polls carry the key header");

  // Continuation: last frame from segment 1 becomes segment 2's image_url
  const calls2 = [];
  const fakeFetch2 = async (url, init) => {
    calls2.push({ url, init });
    if (init && init.method === "POST") return fakeRes(200, { request_id: "req-10", status_url: "https://queue.fal.run/m/requests/req-10/status", response_url: "https://queue.fal.run/m/requests/req-10" });
    if (url.endsWith("/status")) return fakeRes(200, { status: "COMPLETED" });
    return fakeRes(200, { video: { url: "https://v.example/seg2.mp4" }, seed: 8 });
  };
  const out2 = await GEN.runGeneration({
    fetchImpl: fakeFetch2, key: "k", modelId: "seedance",
    job: { prompt: "she smiles", aspect: "16:9", duration: 10, imageUrl: out.lastFrameUrl },
    pollMs: 1, sleep: async () => {}
  });
  ok(out2.mode === "i2v" && JSON.parse(calls2[0].init.body).image_url === "https://v.example/final.jpg", "gen: continuation submits previous last frame as image_url");

  // Dance segments flow through the same front door
  const danceSeg = PF.build(E, { idea: "an elegant woman dancing ballet-modern in a sunlit studio", trackId: "dance", genre: "dance", model: "seedance", aspect: "16:9", duration: 20 });
  const dsub = GEN.buildSubmit("seedance", { prompt: danceSeg.board.studio.prompt_text, aspect: "16:9", duration: 20 });
  ok(dsub.body.duration === "20" && dsub.body.prompt.includes("Choreography"), "gen: dance segment prompt submits at full 20s on seedance");
  const dsubK = GEN.buildSubmit("kling", { prompt: danceSeg.board.studio.prompt_text, aspect: "16:9", duration: 20, negativePrompt: danceSeg.negativeField || undefined });
  ok(dsubK.durationUsed === 10 && dsubK.notes.length > 0, "gen: dance 20s segment snaps to 10s on kling with a note");

  // Failure paths
  const failFetch = async (url, init) => {
    if (init && init.method === "POST") return fakeRes(200, { request_id: "r", status_url: "https://queue.fal.run/m/requests/r/status", response_url: "https://queue.fal.run/m/requests/r" });
    return fakeRes(200, { status: "FAILED" });
  };
  let err = null;
  try { await GEN.runGeneration({ fetchImpl: failFetch, key: "k", modelId: "kling", job: { prompt: "x", duration: 5 }, pollMs: 1, sleep: async () => {} }); }
  catch (e) { err = e; }
  ok(err && err.kind === "failed", "gen: FAILED status throws kind=failed");

  err = null;
  try { await GEN.runGeneration({ fetchImpl: async () => fakeRes(401, { detail: "nope" }), key: "bad", modelId: "kling", job: { prompt: "x", duration: 5 }, sleep: async () => {} }); }
  catch (e) { err = e; }
  ok(err && err.kind === "auth" && err.status === 401, "gen: bad key throws kind=auth");

  err = null; let fetchCalled = false;
  try { await GEN.runGeneration({ fetchImpl: async () => { fetchCalled = true; return fakeRes(200, {}); }, key: "", modelId: "kling", job: { prompt: "x", duration: 5 } }); }
  catch (e) { err = e; }
  ok(err && err.kind === "auth" && !fetchCalled, "gen: missing key fails before any fetch");

  let clock = 0;
  const slowFetch = async (url, init) => {
    if (init && init.method === "POST") return fakeRes(200, { request_id: "slow", status_url: "https://queue.fal.run/m/requests/slow/status", response_url: "https://queue.fal.run/m/requests/slow" });
    return fakeRes(200, { status: "IN_PROGRESS" });
  };
  err = null;
  try {
    await GEN.runGeneration({
      fetchImpl: slowFetch, key: "k", modelId: "seedance", job: { prompt: "x", duration: 5 },
      pollMs: 100, timeoutMs: 250, sleep: async ms => { clock += ms; }, now: () => clock
    });
  } catch (e) { err = e; }
  ok(err && err.kind === "timeout" && err.requestId === "slow", "gen: timeout throws with request id for dashboard follow-up");

  // Transient poll failures are tolerated, then succeed
  let flakyPolls = 0;
  const flakyFetch = async (url, init) => {
    if (init && init.method === "POST") return fakeRes(200, { request_id: "f", status_url: "https://queue.fal.run/m/requests/f/status", response_url: "https://queue.fal.run/m/requests/f" });
    if (url.endsWith("/status")) {
      flakyPolls++;
      if (flakyPolls <= 2) throw new Error("socket hangup");
      return fakeRes(200, { status: "COMPLETED" });
    }
    return fakeRes(200, { video: { url: "https://v.example/flaky.mp4" } });
  };
  const out3 = await GEN.runGeneration({ fetchImpl: flakyFetch, key: "k", modelId: "kling", job: { prompt: "x", duration: 5 }, pollMs: 1, sleep: async () => {} });
  ok(out3.videoUrl.endsWith("flaky.mp4"), "gen: transient poll failures tolerated");

  ok(await GEN.cancelGeneration(async () => fakeRes(200, {}), "k", "https://queue.fal.run/m/requests/f/cancel") === true, "gen: cancel reports success");
  ok(await GEN.cancelGeneration(async () => { throw new Error("down"); }, "k", "https://x") === false, "gen: cancel failure is non-fatal");
  ok(await GEN.cancelGeneration(async () => fakeRes(200, {}), "k", null) === false, "gen: cancel without url is a no-op");

  // ---- Chinese providers (ark / dashscope / minimax, mock-tested) ----
  const ARK = GEN.PROVIDERS.ark, DS = GEN.PROVIDERS.dashscope, MM = GEN.PROVIDERS.minimax;
  ok(ARK && DS && MM && GEN.PROVIDERS.fal, "gen-cn: four providers registered");
  ok(ARK.keyStore !== DS.keyStore && DS.keyStore !== MM.keyStore && MM.keyStore !== ARK.keyStore, "gen-cn: per-provider key storage slots differ");
  ok(GEN.PROVIDERS.fal.keyStore === "pf-studio-fal-key", "gen-cn: fal keeps its original key slot");

  // Ark request shaping
  const a1 = GEN.buildSubmitFor("ark", "seedance2", { prompt: "a cat by the sea", aspect: "9:16", duration: 10 });
  ok(a1.url === "https://ark.cn-beijing.volces.com/api/v3/contents/generations/tasks", "ark: submit endpoint");
  ok(a1.body.model === "doubao-seedance-2-0-260128" && a1.mode === "t2v", "ark: seedance 2.0 model id");
  ok(a1.body.content[0].type === "text" && a1.body.content[0].text === "a cat by the sea", "ark: text content item");
  ok(a1.body.ratio === "9:16" && a1.body.duration === 10 && a1.body.resolution === "720p", "ark: ratio/duration/resolution");
  ok(a1.body.return_last_frame === true && a1.body.generate_audio === true && a1.body.watermark === false, "ark: last frame requested, audio on, no watermark");
  const a2 = GEN.buildSubmitFor("ark", "seedance2fast", { prompt: "she smiles", aspect: "16:9", duration: 20, imageUrl: "data:image/jpeg;base64,AAAA" });
  ok(a2.mode === "i2v" && a2.body.model === "doubao-seedance-2-0-fast-260128", "ark: fast model i2v");
  ok(a2.body.content[1].type === "image_url" && a2.body.content[1].role === "first_frame" && a2.body.content[1].image_url.url.startsWith("data:"), "ark: first_frame image item accepts data URI");
  ok(a2.durationUsed === 15 && a2.notes.some(n => /render as 15s/.test(n)), "ark: 20s clamps to 15s with a note");
  ok(ARK.authHeaders("k").Authorization === "Bearer k", "ark: Bearer auth");
  const atk = ARK.parseSubmit({ id: "cgt-123" });
  ok(atk.requestId === "cgt-123" && atk.statusUrl.endsWith("/tasks/cgt-123"), "ark: submit parsed to poll url");
  ok(ARK.parseStatus({ status: "queued" }).state === "queued" && ARK.parseStatus({ status: "running" }).state === "running", "ark: queued/running states");
  const arkDone = ARK.parseStatus({ status: "succeeded", content: { video_url: "https://v.example/a.mp4", last_frame_url: "https://v.example/a.jpg" } });
  ok(arkDone.state === "done" && arkDone.result.videoUrl.endsWith("a.mp4") && arkDone.result.lastFrameUrl.endsWith("a.jpg"), "ark: succeeded carries video + last frame inline");
  ok(ARK.parseStatus({ status: "failed", error: { code: "X", message: "moderation" } }).failMessage === "moderation", "ark: failed surfaces error message");
  ok(ARK.parseStatus({ status: "expired" }).state === "failed", "ark: expired counts as failed");
  ok(ARK.httpError(401, { error: { message: "bad" } }).kind === "auth", "ark: 401 -> auth");
  ok(ARK.httpError(429, null).kind === "rate" && ARK.httpError(400, { error: { message: "bad param" } }).kind === "validation", "ark: 429/400 mapping");

  // Ark full mocked run + continuation chaining
  const arkCalls = [];
  let arkPolls = 0;
  const arkFetch = async (url, init) => {
    arkCalls.push({ url, init });
    if (init && init.method === "POST") return fakeRes(200, { id: "cgt-9" });
    arkPolls++;
    if (arkPolls === 1) return fakeRes(200, { status: "running" });
    return fakeRes(200, { status: "succeeded", content: { video_url: "https://v.example/ark1.mp4", last_frame_url: "https://v.example/ark1.jpg" } });
  };
  const arkOut = await GEN.runGeneration({
    fetchImpl: arkFetch, key: "ark-key", providerId: "ark", modelId: "seedance2",
    job: { prompt: "a cat by the sea", aspect: "16:9", duration: 10 }, pollMs: 1, sleep: async () => {}
  });
  ok(arkOut.videoUrl.endsWith("ark1.mp4") && arkOut.lastFrameUrl.endsWith("ark1.jpg"), "ark: mocked run returns video + native last frame");
  ok(arkOut.providerId === "ark" && arkOut.requestId === "cgt-9", "ark: run metadata carries provider");
  ok(arkCalls[0].init.headers.Authorization === "Bearer ark-key", "ark: submit carries Bearer key");
  const arkCalls2 = [];
  const arkFetch2 = async (url, init) => {
    arkCalls2.push({ url, init });
    if (init && init.method === "POST") return fakeRes(200, { id: "cgt-10" });
    return fakeRes(200, { status: "succeeded", content: { video_url: "https://v.example/ark2.mp4" } });
  };
  const arkOut2 = await GEN.runGeneration({
    fetchImpl: arkFetch2, key: "k", providerId: "ark", modelId: "seedance2",
    job: { prompt: "she smiles", aspect: "16:9", duration: 10, imageUrl: arkOut.lastFrameUrl }, pollMs: 1, sleep: async () => {}
  });
  const arkBody2 = JSON.parse(arkCalls2[0].init.body);
  ok(arkOut2.mode === "i2v" && arkBody2.content[1].image_url.url === "https://v.example/ark1.jpg" && arkBody2.content[1].role === "first_frame", "ark: continuation submits previous last frame as first_frame");
  let arkCancelMethod = null;
  ok(await GEN.cancelGeneration(async (u, init) => { arkCancelMethod = init.method; return fakeRes(200, {}); }, "k", { cancelUrl: "https://ark.cn-beijing.volces.com/api/v3/contents/generations/tasks/cgt-9" }, "ark") === true && arkCancelMethod === "DELETE", "ark: cancel dispatches DELETE");

  // DashScope request shaping
  const d1 = GEN.buildSubmitFor("dashscope", "wan26", { prompt: "a cat by the sea", aspect: "9:16", duration: 10, negativePrompt: "logos" });
  ok(d1.url === "https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis", "ds: submit endpoint");
  ok(d1.body.model === "wan2.6-t2v" && d1.body.input.prompt === "a cat by the sea" && d1.body.input.negative_prompt === "logos", "ds: t2v model + negative field");
  ok(d1.body.parameters.size === "720*1280" && d1.body.parameters.duration === 10, "ds: t2v size from aspect");
  ok(d1.body.parameters.prompt_extend === false && d1.body.parameters.watermark === false, "ds: prompt rewrite off, no watermark");
  const d2 = GEN.buildSubmitFor("dashscope", "wan26flash", { prompt: "she smiles", aspect: "16:9", duration: 20, imageUrl: "data:image/jpeg;base64,BBBB" });
  ok(d2.mode === "i2v" && d2.body.model === "wan2.6-i2v-flash" && d2.body.input.img_url.startsWith("data:"), "ds: i2v flash model + img_url data URI");
  ok(d2.body.parameters.resolution === "720P" && !("size" in d2.body.parameters), "ds: i2v uses resolution tier, not size");
  ok(d2.durationUsed === 15 && d2.notes.some(n => /first frame's aspect/.test(n)), "ds: i2v aspect-follows-frame note");
  const d3 = GEN.buildSubmitFor("dashscope", "wan26flash", { prompt: "waves", aspect: "16:9", duration: 5 });
  ok(d3.body.model === "wan2.6-t2v" && d3.notes.some(n => /image-to-video only/.test(n)), "ds: flash t2v falls back to wan2.6-t2v with a note");
  const dsh = DS.authHeaders("sk-x");
  ok(dsh.Authorization === "Bearer sk-x" && dsh["X-DashScope-Async"] === "enable", "ds: Bearer + async header");
  const dtk = DS.parseSubmit({ output: { task_id: "t-1", task_status: "PENDING" }, request_id: "r" });
  ok(dtk.requestId === "t-1" && dtk.statusUrl.endsWith("/tasks/t-1"), "ds: submit parsed");
  ok(DS.parseStatus({ output: { task_status: "PENDING" } }).state === "queued", "ds: PENDING -> queued");
  ok(DS.parseStatus({ output: { task_status: "RUNNING" } }).state === "running", "ds: RUNNING -> running");
  const dsDone = DS.parseStatus({ output: { task_status: "SUCCEEDED", video_url: "https://v.example/d.mp4" } });
  ok(dsDone.state === "done" && dsDone.result.videoUrl.endsWith("d.mp4") && dsDone.result.lastFrameUrl === null, "ds: SUCCEEDED carries video, no last frame");
  const dsFail = DS.parseStatus({ output: { task_status: "FAILED", code: "InvalidParameter", message: "size mismatch" } });
  ok(dsFail.state === "failed" && dsFail.failMessage === "size mismatch", "ds: FAILED surfaces message");
  ok(DS.httpError(401, { code: "InvalidApiKey", message: "No API-key provided." }).kind === "auth", "ds: InvalidApiKey -> auth");
  ok(DS.httpError(429, { code: "Throttling.RateQuota" }).kind === "rate", "ds: throttling -> rate");
  ok(DS.httpError(400, { code: "InvalidParameter", message: "x" }).kind === "validation", "ds: 400 -> validation");

  // DashScope full mocked run (i2v continuation via captured frame)
  const dsCalls = [];
  let dsPolls = 0;
  const dsFetch = async (url, init) => {
    dsCalls.push({ url, init });
    if (init && init.method === "POST") return fakeRes(200, { output: { task_id: "t-9", task_status: "PENDING" }, request_id: "r9" });
    dsPolls++;
    if (dsPolls === 1) return fakeRes(200, { output: { task_id: "t-9", task_status: "RUNNING" } });
    return fakeRes(200, { output: { task_id: "t-9", task_status: "SUCCEEDED", video_url: "https://v.example/ds2.mp4" } });
  };
  const dsOut = await GEN.runGeneration({
    fetchImpl: dsFetch, key: "sk-test", providerId: "dashscope", modelId: "wan26",
    job: { prompt: "she smiles", aspect: "16:9", duration: 10, imageUrl: "data:image/jpeg;base64,CCCC" }, pollMs: 1, sleep: async () => {}
  });
  ok(dsOut.videoUrl.endsWith("ds2.mp4") && dsOut.mode === "i2v" && dsOut.lastFrameUrl === null, "ds: mocked i2v run completes, last frame left to canvas capture");
  ok(dsCalls[0].init.headers["X-DashScope-Async"] === "enable" && dsCalls[0].init.headers.Authorization === "Bearer sk-test", "ds: submit headers");
  err = null;
  try {
    await GEN.runGeneration({
      fetchImpl: async (url, init) => (init && init.method === "POST")
        ? fakeRes(200, { output: { task_id: "t-f", task_status: "PENDING" } })
        : fakeRes(200, { output: { task_status: "FAILED", code: "InvalidParameter", message: "size mismatch" } }),
      key: "k", providerId: "dashscope", modelId: "wan26", job: { prompt: "x", duration: 5 }, pollMs: 1, sleep: async () => {}
    });
  } catch (e) { err = e; }
  ok(err && err.kind === "failed" && /size mismatch/.test(err.message), "ds: FAILED poll throws with provider detail");

  // MiniMax request shaping
  const m1 = GEN.buildSubmitFor("minimax", "hailuo23", { prompt: "a cat by the sea", aspect: "9:16", duration: 15 });
  ok(m1.url === "https://api.minimaxi.com/v1/video_generation", "mm: submit endpoint");
  ok(m1.body.model === "MiniMax-Hailuo-2.3" && m1.body.duration === 10 && m1.body.resolution === "768P", "mm: 15s snaps to 10s at 768P");
  ok(m1.body.prompt_optimizer === false, "mm: prompt optimizer off (our prompts are pre-structured)");
  ok(m1.notes.some(n => /no aspect parameter/.test(n)), "mm: t2v aspect limitation surfaced");
  const m2 = GEN.buildSubmitFor("minimax", "hailuo23fast", { prompt: "she smiles", aspect: "16:9", duration: 6, imageUrl: "data:image/jpeg;base64,DDDD" });
  ok(m2.mode === "i2v" && m2.body.model === "MiniMax-Hailuo-2.3-Fast" && m2.body.first_frame_image.startsWith("data:"), "mm: fast i2v first_frame_image data URL");
  const m3 = GEN.buildSubmitFor("minimax", "hailuo23fast", { prompt: "waves", aspect: "16:9", duration: 6 });
  ok(m3.body.model === "MiniMax-Hailuo-2.3" && m3.notes.some(n => /image-to-video only/.test(n)), "mm: fast t2v falls back to 2.3 with a note");
  ok(MM.authHeaders("k").Authorization === "Bearer k", "mm: Bearer auth");
  const mtk = MM.parseSubmit({ task_id: "mm-1", base_resp: { status_code: 0, status_msg: "success" } });
  ok(mtk.requestId === "mm-1" && mtk.statusUrl.includes("/v1/query/video_generation?task_id=mm-1"), "mm: submit parsed");
  ok(MM.parseStatus({ status: "Queueing", base_resp: { status_code: 0 } }).state === "queued", "mm: Queueing -> queued");
  ok(MM.parseStatus({ status: "Processing", base_resp: { status_code: 0 } }).state === "running", "mm: Processing -> running");
  const mmDone = MM.parseStatus({ status: "Success", file_id: "f-1", base_resp: { status_code: 0 } });
  ok(mmDone.state === "done" && mmDone.fileId === "f-1" && !mmDone.result, "mm: Success yields file_id, result needs retrieve step");
  ok(MM.parseResult({ file: { download_url: "https://v.example/mm.mp4" }, base_resp: { status_code: 0 } }).videoUrl.endsWith("mm.mp4"), "mm: retrieve parsed to download_url");
  threw = false;
  try { MM.parseSubmit({ base_resp: { status_code: 1004, status_msg: "login fail" } }); } catch (e) { threw = e.kind === "auth"; }
  ok(threw, "mm: base_resp 1004 -> auth");
  threw = false;
  try { MM.parseStatus({ base_resp: { status_code: 1002, status_msg: "rate" } }); } catch (e) { threw = e.kind === "rate"; }
  ok(threw, "mm: base_resp 1002 -> rate");
  threw = false;
  try { MM.parseStatus({ base_resp: { status_code: 1008, status_msg: "insufficient balance" } }); } catch (e) { threw = e.kind === "validation"; }
  ok(threw, "mm: base_resp 1008 -> validation (balance)");
  ok(MM.httpError(401, null).kind === "auth" && MM.httpError(429, null).kind === "rate", "mm: http mapping");

  // MiniMax full mocked run incl. files/retrieve step
  const mmCalls = [];
  let mmPolls = 0;
  const mmFetch = async (url, init) => {
    mmCalls.push({ url, init });
    if (init && init.method === "POST") return fakeRes(200, { task_id: "mm-9", base_resp: { status_code: 0, status_msg: "success" } });
    if (url.includes("/v1/query/video_generation")) {
      mmPolls++;
      if (mmPolls === 1) return fakeRes(200, { status: "Processing", base_resp: { status_code: 0 } });
      return fakeRes(200, { status: "Success", file_id: "f-9", base_resp: { status_code: 0 } });
    }
    if (url.includes("/v1/files/retrieve")) return fakeRes(200, { file: { download_url: "https://v.example/mm9.mp4" }, base_resp: { status_code: 0 } });
    return fakeRes(404, {});
  };
  const mmOut = await GEN.runGeneration({
    fetchImpl: mmFetch, key: "mm-key", providerId: "minimax", modelId: "hailuo23",
    job: { prompt: "a cat by the sea", aspect: "16:9", duration: 6 }, pollMs: 1, sleep: async () => {}
  });
  ok(mmOut.videoUrl.endsWith("mm9.mp4") && mmOut.requestId === "mm-9", "mm: mocked run completes through retrieve step");
  ok(mmCalls.some(c => c.url.includes("/v1/files/retrieve?file_id=f-9")), "mm: retrieve called with the polled file_id");
  ok(mmCalls[0].init.headers.Authorization === "Bearer mm-key", "mm: submit carries Bearer key");
  ok(await GEN.cancelGeneration(async () => fakeRes(200, {}), "k", { cancelUrl: null }, "minimax") === false, "mm: cancel honestly unsupported in v1");

  // Unknown provider/model rejected before network
  threw = false;
  try { GEN.buildSubmitFor("vidu", "x", { prompt: "x" }); } catch (e) { threw = e.kind === "validation"; }
  ok(threw, "gen-cn: browser-blocked providers have no adapter to call");
}

// ---- narrative beat layer (v1.7): JS/Python parity + integration ----
{
  const FIX = JSON.parse(readFileSync(join(root, "tools", "narrative_fixture.json"), "utf8"));

  function deepEq(a, b, path) {
    // Structural equality with float tolerance; returns first mismatch path.
    if (typeof a === "number" && typeof b === "number") {
      return Math.abs(a - b) <= 1e-9 ? null : `${path}: ${a} !== ${b}`;
    }
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
      return a === b ? null : `${path}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`;
    }
    if (Array.isArray(a) !== Array.isArray(b)) return `${path}: array/object mismatch`;
    const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    if (ka.join(",") !== kb.join(",")) return `${path}: keys [${ka}] !== [${kb}]`;
    for (const k of ka) {
      const r = deepEq(a[k], b[k], path + "." + k);
      if (r) return r;
    }
    return null;
  }

  // narrativeCheck parity: score/verdict/dimensions/findings/metrics verbatim
  for (const c of FIX.check_cases) {
    const got = PF.narrativeCheck(E, JSON.parse(JSON.stringify(c.board)));
    const exp = c.expected;
    const tag = "narrative parity " + c.name;
    ok(got.verdict === exp.verdict, `${tag}: verdict ${got.verdict} !== ${exp.verdict}`);
    ok(got.score === exp.score, `${tag}: score ${got.score} !== ${exp.score}`);
    ok(got.blocked === exp.blocked, `${tag}: blocked ${got.blocked} !== ${exp.blocked}`);
    ok(deepEq(got.dimensions, exp.dimensions, "dimensions") === null,
      `${tag}: dimensions ${JSON.stringify(got.dimensions)} !== ${JSON.stringify(exp.dimensions)}`);
    const fErr = deepEq(got.findings, exp.findings, "findings");
    ok(fErr === null, `${tag}: findings mismatch at ${fErr}`);
    const mErr = deepEq(got.metrics, exp.metrics, "metrics");
    ok(mErr === null, `${tag}: metrics mismatch at ${mErr}`);
    ok(deepEq(got.top_fixes, exp.top_fixes, "top_fixes") === null, `${tag}: top_fixes mismatch`);
    ok(got.retell === exp.retell, `${tag}: retell mismatch`);
    ok(got.story_sentence === exp.story_sentence, `${tag}: story_sentence mismatch`);
    ok(got.shape === exp.shape, `${tag}: shape ${got.shape} !== ${exp.shape}`);
    ok(got.issues === got.findings, `${tag}: issues aliases findings`);
  }

  // buildNarrative parity: narrative block + per-shot fields deep-equal
  for (const c of FIX.build_cases) {
    const inp = c.input;
    const got = PF.buildNarrative(E, {
      idea: inp.idea, genre: inp.genre, subject: inp.subject,
      beats: inp.beats, starts: inp.starts, durations: inp.durations,
      totalSeconds: inp.total_seconds, segment: inp.segment,
      inherited: inp.inherited ? JSON.parse(JSON.stringify(inp.inherited)) : null,
      prevSeconds: inp.prev_seconds
    });
    const nErr = deepEq(got.narrative, c.expected.narrative, "narrative");
    ok(nErr === null, `narrative build parity ${c.name}: ${nErr}`);
    const fErr = deepEq(got.fields, c.expected.fields, "fields");
    ok(fErr === null, `narrative build parity ${c.name} fields: ${fErr}`);
  }

  // chooseShape grid parity
  for (const c of FIX.shape_cases) {
    const got = PF.chooseShape(E, c.idea, c.genre, c.total_seconds, c.shots);
    ok(got === c.expected,
      `shape parity ${c.genre}/${c.total_seconds}s/${c.shots}shots "${c.idea.slice(0, 20)}": ${got} !== ${c.expected}`);
  }

  // prompt line / similarity / units / retell parity
  for (const c of FIX.prompt_cases) {
    ok(PF.narrativePromptLine(E, c.shot) === c.expected,
      `prompt line parity ${c.name}: "${PF.narrativePromptLine(E, c.shot)}" !== "${c.expected}"`);
  }
  for (const c of FIX.similarity_cases) {
    const got = PF.textSimilarity(E, c.a, c.b);
    ok(Math.abs(got - c.expected) <= 1e-9,
      `similarity parity "${c.a.slice(0, 20)}": ${got} !== ${c.expected}`);
  }
  for (const c of FIX.unit_cases) {
    ok(PF.sentenceUnits(E, c.text) === c.expected,
      `units parity "${c.text.slice(0, 24)}": ${PF.sentenceUnits(E, c.text)} !== ${c.expected}`);
  }
  for (const c of FIX.retell_cases) {
    ok(PF.retellSentence(E, c.narrative) === c.expected,
      `retell parity ${c.name}`);
  }

  // Integration: every track build carries the narrative layer and passes Gate N
  for (const track of E.tracks) {
    for (const duration of [5, 10, 15, 20]) {
      const r = PF.build(E, { idea: track.examples[0], trackId: track.id, duration });
      const tag = `narrative integration ${track.id}/${duration}s`;
      ok(r.board.narrative && r.board.narrative.story_sentence, `${tag}: narrative block present`);
      ok(r.board.shots.every(s => s.beat_role && s.value_name && s.causal_link), `${tag}: shot beat fields present`);
      ok(r.narrative.verdict === "pass" && r.narrative.score === 100,
        `${tag}: Gate N pass 100 (got ${r.narrative.verdict} ${r.narrative.score}: ${r.narrative.findings.map(f => f.message).join(" | ")})`);
      ok(r.lintAfter.score === 18, `${tag}: lint still 18/18`);
      ok(r.board.tail_frame.narrative && r.board.tail_frame.narrative.segment === "full", `${tag}: tail frame carries narrative state`);
      for (let i = 1; i < r.board.shots.length; i++) {
        ok(r.board.shots[i].start_state.value_charge === r.board.shots[i - 1].end_state.value_charge,
          `${tag}: SNAP value_charge chain link ${i}`);
        ok(r.board.shots[i].start_state.want_progress === r.board.shots[i - 1].end_state.want_progress,
          `${tag}: SNAP want_progress chain link ${i}`);
      }
    }
  }

  // Continuation: seg2 inherits the spine, closes the loop, SNAP narrative state crosses
  const nseg1 = PF.build(E, { idea: "a boy rides a bicycle carrying a girl along the sea", trackId: "healing", duration: 15 });
  const nseg2 = PF.build(E, { idea: "they stop at a small seaside cafe and share a drink", trackId: "healing", duration: 15, prevBoard: nseg1.board });
  ok(nseg2.board.narrative.segment === "seg2", "narrative cont: segment seg2");
  ok(nseg2.board.narrative.story_sentence === nseg1.board.narrative.story_sentence, "narrative cont: spine inherited verbatim");
  ok(nseg2.board.narrative.prev_seconds === 15 && nseg2.board.narrative.film_seconds === 30, "narrative cont: film timeline accumulates");
  ok(nseg2.board.narrative.setups.includes("S1"), "narrative cont: setups carried across the seam");
  ok(nseg2.narrative.verdict === "pass" && nseg2.narrative.score === 100,
    `narrative cont: seg2 Gate N pass (got ${nseg2.narrative.verdict} ${nseg2.narrative.score}: ${nseg2.narrative.findings.map(f => f.message).join(" | ")})`);
  ok(nseg2.board.shots[0].start_state.value_charge === nseg1.board.shots[2].end_state.value_charge,
    "narrative cont: value_charge crosses the segment seam");
  ok((nseg2.board.grammar.continuation_problems || []).length === 0, "narrative cont: seam contract still clean");
  ok(nseg2.board.continuity.inherited.some(s => /narrative spine/.test(s)), "narrative cont: inheritance declared");

  // Mutated board: the gate catches pictures-without-change on Studio boards too
  const deadBoard = JSON.parse(JSON.stringify(nseg1.board));
  deadBoard.shots.forEach(s => { s.value_after = s.value_before; s.causal_link = "and_then"; });
  const deadReport = PF.narrativeCheck(E, deadBoard);
  ok(deadReport.blocked && deadReport.findings.some(f => f.rule === "N3"),
    "narrative gate: dead-shot mutation blocked by N3");
  const noNarr = PF.narrativeCheck(E, { shots: nseg1.board.shots });
  ok(noNarr.verdict === "no_narrative" && noNarr.score === null,
    "narrative gate: missing block reports no_narrative, no crash");

  // Share text carries the narrative score when provided
  const stN = PF.shareText(E, { idea: "a cat sleeps in a sun patch", trackId: "healing", model: "seedance", aspect: "16:9", duration: 10 }, 1, 18, 100);
  ok(stN.includes("1 → 18/18") && stN.includes("narrative 100/100"), "share text carries narrative score");
  const stPlain = PF.shareText(E, { idea: "a cat sleeps in a sun patch", trackId: "healing", model: "seedance", aspect: "16:9", duration: 10 }, 1, 18);
  ok(!stPlain.includes("narrative"), "share text without narrative score unchanged");

  // Engine data is v2.6.0 with the narrative payload (32 genres)
  ok(E.source.version === "2.6.0", "engine data source is v2.6.0");

  // v2.4 realism layer: packs exported, JS/Python parity on probes
  ok(E.realism && Object.keys(E.realism.packs).length === 8,
    "realism exports 8 process packs");
  ok(E.realism.packs.makeup.chain.contact.includes("no powder cloud"),
    "makeup pack carries matte-puff physics");
  const probe = E.realism.probe;
  const jsBlock = PF.realismBlock(E, "a makeup transformation with a powder puff and blush");
  ok(jsBlock === probe.makeup_block, "realism block parity with Python");
  const fakeText = "A beautiful woman sits at a perfectly arranged vanity display. She presses a powder puff to her cheek and instantly becomes fully made up, a saturated pink patch on each cheek, a small cloud of powder rising. Split screen panels show her face from three angles.";
  const jsFake = PF.realismScore(E, fakeText, "makeup transformation");
  ok(jsFake.score === probe.fake_score.score &&
     JSON.stringify(jsFake.misses) === JSON.stringify(probe.fake_score.misses),
    "realism fake-probe parity with Python");
  ok(jsFake.misses.includes("powder cloud from a matte puff"),
    "powder-cloud physics penalised");
  const built = PF.build(E, { idea: "a makeup transformation at a vanity, powder puff and blush", trackId: "beauty", model: "seedance", aspect: "16:9", duration: 10 });
  ok(built.text.includes("Real process staging") && built.text.includes("mirror"),
    "built prompt carries real process staging");
  ok(built.realismAfter && built.realismAfter.score >= E.realism.threshold,
    "built prompt clears the realism threshold");
  ok(built.realismAfter.pack === "makeup", "makeup pack detected in build");
  const builtKling = PF.build(E, { idea: "a makeup transformation at a vanity", trackId: "beauty", model: "kling", aspect: "16:9", duration: 10 });
  ok(builtKling.text.includes("Realism: real process") &&
     builtKling.realismAfter.score >= E.realism.threshold,
    "kling build uses compact realism and clears the threshold");
  ok(builtKling.warnings.some(w => w.includes("2500")),
    "kling ceiling still warned by dialect validation");
  const stR = PF.shareText(E, { idea: "makeup", trackId: "healing", model: "seedance", aspect: "16:9", duration: 10 }, 1, 18, 100, 92);
  ok(stR.includes("realism 92/100"), "share text carries realism score");
  ok(E.genre_order.length === 32, "32 genres in engine data");
  ok(E.narrative && E.narrative.genre_seeds.history.value_name === "legacy", "v1.8 genre seeds exported");
  ok(E.narrative && E.narrative.genre_seeds.healing.value_name === "closeness", "narrative data exported");

  // v2.0 output shelf: cases, looks, categories, real motion match
  const shelf = E.shelf;
  ok(shelf && shelf.cases.length === 11, "shelf carries 11 production cases");
  ok(shelf.cases.every(c => c.evidence_verdict && Object.keys(c.metrics).length > 0),
    "every shelf case carries measured evidence");
  ok(shelf.cases.filter(c => c.poster && c.video).length === 6 &&
     shelf.cases.filter(c => c.placeholder).length === 5 &&
     shelf.cases.filter(c => c.placeholder).every(c => !c.poster && !c.video),
    "shelf posters only where the real film ships; v2.5 technique cases are labelled placeholders");
  ok(shelf.looks.length === 14 && shelf.looks.some(l => l.id === "ember-dark")
    && shelf.looks.some(l => l.id === "line-boil")
    && shelf.looks.some(l => l.id === "isometric-section"),
    "shelf carries 14 looks incl. ember-dark, line-boil and isometric-section");
  ok(shelf.categories.length === 6 && shelf.template_total === 28,
    "shelf motion catalog: 6 categories, 28 templates");
  const sample = shelf.motion_sample.table;
  ok(sample.look === "ember-dark" && sample.matches.length === 5,
    "shelf motion sample: 5 shots under ember-dark");
  ok(sample.matches[0].category === "hook-title" &&
     sample.matches[4].category === "end-cta",
    "shelf motion sample arcs hook -> CTA");
  ok(sample.matches.every(m => m.look === sample.look && m.reason),
    "shelf motion sample: one look, every row reasoned");

  // v2.5 parametric camera: focal table, spec-text parity, lens line
  const ft = E.cameras.focal_table;
  ok(ft && ft.film_gauge === 35 &&
     JSON.stringify(ft.bands.map(b => b.focal_mm)) === JSON.stringify([24, 35, 50, 85]),
    "focal table carries 24/35/50/85mm bands on a 35mm film gauge");
  ok(ft.bands.every(b => b.fov_deg > 0 && b.hfov_deg > b.fov_deg),
    "focal bands carry vertical and horizontal FOV");
  ok(PF.cameraSpecText({ focal_mm: 35, fov_deg: 37.8, dolly: { from_m: 3, to_m: 1.8 } }) === ft.probe.dolly_text,
    "camera spec text parity: dolly");
  ok(PF.cameraSpecText({ focal_mm: 50, fov_deg: 27, zoom: { from_x: 1, to_x: 1.6 } }) === ft.probe.zoom_text,
    "camera spec text parity: zoom");
  const healCam = PF.build(E, { idea: "a boy rides a bicycle along the sea", trackId: "healing", model: "seedance", aspect: "16:9", duration: 10 });
  ok(healCam.text.includes("35mm lens (37.8° vertical field of view)"),
    "lens spec states focal length and vertical FOV");
  ok(healCam.text.includes("push-ins are physical dollies") && healCam.text.includes("(not a lens zoom)"),
    "push-in genre declares dolly, not zoom");
  const prodCam = PF.build(E, { idea: "wireless earbuds click into their case", trackId: "product", model: "seedance", aspect: "16:9", duration: 10 });
  ok(prodCam.text.includes(ft.probe.anchor_lines.alexa),
    "no-move genre lens line matches the package probe verbatim");
  ok(PF.moveDeclaration("slow zoom-in on the label") !== null &&
     PF.moveDeclaration("slow zoom-in on the label").includes("lens zooms"),
    "explicit zoom language declares lens zoom");
  ok(PF.moveDeclaration("locked wide, held") === null,
    "locked move needs no dolly/zoom declaration");

  // v2.5 physics vocabulary: bands exported, sentence in pack builds
  const phys = E.realism.physics;
  ok(phys && phys.restitution_bands.length > 0 && phys.friction_bands.length > 0 &&
     phys.gravity_scale.some(g => g.name === "earth" && g.scale === 1),
    "physics table carries restitution/friction bands and earth gravity");
  ok(phys.default_text.includes("restitution 0.2") && phys.default_text.includes("friction 0.5"),
    "physics default sentence carries numeric bands");
  const physBuilt = PF.build(E, { idea: "a makeup transformation at a vanity, powder puff and blush", trackId: "beauty", model: "seedance", aspect: "16:9", duration: 10 });
  ok(physBuilt.text.includes("Physics: gravity x1 (earth); restitution 0.2") &&
     physBuilt.text.includes("friction 0.5 (wood floor)"),
    "pack-active build appends the quantified physics sentence");
  ok(!builtKling.text.includes("Physics:"),
    "compact Kling build keeps the short realism form (no physics sentence)");
  const genericBuilt = PF.build(E, { idea: "a quiet moment by the sea", trackId: "healing", model: "seedance", aspect: "16:9", duration: 10 });
  ok(!genericBuilt.text.includes("Physics:"),
    "no process pack, no physics sentence");

  // v2.5 motion vocabulary: new easings, stagger, inertia, bounce springs
  const md = E.motion_design;
  ok(md.easings.anticipate && md.easings.lift && md.easings["back-out"],
    "easings include anticipate, lift and back-out");
  ok(md.stagger && md.stagger.from.includes("center") && md.stagger.probe.total_ms === 320,
    "stagger orchestration exported with probe");
  ok(md.inertia && md.inertia.power === 0.8 && md.inertia.time_constant_ms === 325,
    "inertia fling parameters exported");
  ok(md.spring_bounce && md.spring_bounce.probe.zeta === 0.7 &&
     md.spring_bounce.zeta_map["0"] === 1,
    "duration+bounce spring mapping exported");

  // v2.5 technique cards: five recipes on the shelf payload
  ok(Array.isArray(E.techniques) && E.techniques.length === 5 &&
     E.techniques.some(t => t.id === "product-reveal") &&
     E.techniques.some(t => t.id === "isometric-section"),
    "five technique cards exported incl. product-reveal and isometric-section");
  ok(E.techniques.every(t => t.name && t.id && Array.isArray(t.genres)),
    "every technique card carries name, id and genres");

  // v2.6 single-shot spec: trajectories/elements exported, JS/Python
  // parity pinned by the generated probe (golden case: hotel selfie,
  // 8s, 115 BPM -> 18 segments).
  const SS = E.shotspec;
  ok(SS && SS.trajectory_order.length === 5 &&
     SS.trajectory_order[0] === "selfie_whip_arc" &&
     SS.element_order.length === 8,
    "shotspec exports 5 trajectories and 8 elements with order arrays");
  const canon = x => Array.isArray(x) ? x.map(canon)
    : (x && typeof x === "object")
      ? Object.fromEntries(Object.keys(x).sort().map(k => [k, canon(x[k])]))
      : x;
  const specProbe = SS.probe;
  const jsSpec = PF.shotSpec(E, specProbe.idea, specProbe.seconds,
    { bpm: specProbe.bpm });
  ok(JSON.stringify(canon(jsSpec)) === JSON.stringify(canon(specProbe.spec)),
    "shotspec golden spec parity with Python");
  ok(PF.formatShotSpec(E, jsSpec) === specProbe.text,
    "shotspec golden text parity with Python");
  ok(jsSpec.segments.length === 18 &&
     jsSpec.trajectory === "selfie_whip_arc" &&
     jsSpec.subject === "young woman" && jsSpec.indoor === true,
    "golden case: 18 segments, selfie_whip_arc, subject and indoor");
  ok(JSON.stringify(jsSpec.beat_map.beats) ===
     JSON.stringify([0, 0.522, 1.043, 1.565, 2.087, 2.609, 3.13,
       3.652, 4.174, 4.696, 5.217, 5.739, 6.261, 6.783, 7.304, 7.826]),
    "golden case: 115 BPM beat table matches Python");
  ok(jsSpec.negatives.length === 12 &&
     jsSpec.negatives[0].startsWith("no bent or warped window frames") &&
     jsSpec.negatives.some(n => n.startsWith("no auto-leveled horizon")) &&
     jsSpec.negatives[jsSpec.negatives.length - 1] === "low quality",
    "golden case: element negatives first, generic tail kept");
  ok(PF.validateShotSpec(E, jsSpec).length === 0 &&
     specProbe.findings.length === 0,
    "golden case: validate_shot_spec clean both sides");

  // Coverage: abutting segments, exact span, band, for every
  // trajectory across durations; beat spacing is exact BPM math.
  for (const traj of SS.trajectory_order) {
    for (const secs of [3, 5, 8, 10, 15]) {
      const sp = PF.shotSpec(E, "a dancer in a bright studio", secs,
        { bpm: 115, trajectory: traj });
      const segs = sp.segments;
      ok(segs[0].start === 0 &&
         Math.abs(segs[segs.length - 1].end - secs) <= 0.011 &&
         segs.every((s, i) => i === 0 || s.start === segs[i - 1].end) &&
         segs.every(s => s.end - s.start >= SS.segment_min_s - 0.02 &&
                         s.end - s.start <= SS.segment_max_s + 0.02),
        `shotspec coverage ${traj} ${secs}s: ${segs.length} segments abut in band`);
      ok(PF.validateShotSpec(E, sp).length === 0,
        `shotspec validate clean ${traj} ${secs}s`);
    }
  }
  const beatSpec = PF.shotSpec(E, "a quiet moment by the sea", 10,
    { bpm: 115 });
  ok(beatSpec.beat_map.interval_s === 0.5217 &&
     beatSpec.beat_map.beats.every((b, i, arr) =>
       i === 0 || Math.abs((b - arr[i - 1]) - 60 / 115) <= 0.002) &&
     beatSpec.beat_map.alignment.every(a =>
       beatSpec.beat_map.beats.includes(a.beat_s) &&
       Math.abs(a.delta_s) <= 30 / 115 + 0.002),
    "beat map: exact 60/BPM spacing, turns on nearest beats");
  const assumed = PF.shotSpec(E, "a quiet moment by the sea", 10);
  ok(assumed.beat_map.assumed === true && assumed.beat_map.bpm === 120 &&
     PF.formatShotSpec(E, assumed).includes("assumed grid"),
    "no BPM -> marked assumed 120 BPM grid");

  // Element negatives trigger on cues, stay silent otherwise.
  const mirrorSpec = PF.shotSpec(E, "woman checking her mirror selfie", 6);
  ok(mirrorSpec.elements.includes("mirror") &&
     mirrorSpec.negatives.some(n => n.includes("reflection must match")),
    "mirror cue earns the reflection negative");
  const seaSpec = PF.shotSpec(E, "a quiet moment by the sea", 10);
  ok(seaSpec.elements.includes("water") &&
     !seaSpec.elements.includes("mirror") &&
     !seaSpec.elements.includes("phone_selfie"),
    "sea earns water only, no mirror/phone false triggers");
  const explicit = PF.shotSpec(E, "a quiet moment", 6,
    { elements: ["water", "window_frame"] });
  ok(JSON.stringify(explicit.elements) ===
       JSON.stringify(["water", "window_frame"]) &&
     explicit.negatives[0].startsWith("no bent or warped window frames"),
    "explicit elements kept, negatives in canonical order");
  let threw = false;
  try { PF.shotSpec(E, "x", 5, { trajectory: "nope" }); }
  catch (e) { threw = true; }
  ok(threw, "unknown trajectory throws");

  // build() integration: opt-in singleShot appends the block and
  // swaps the negative field; default output carries neither.
  const single = PF.build(E, {
    idea: specProbe.idea, trackId: "beauty", model: "kling",
    aspect: "9:16", duration: 8, singleShot: true, bpm: 115
  });
  ok(single.shotSpec && single.shotSpec.segments.length === 18 &&
     single.board.shot_spec === single.shotSpec &&
     single.text.includes("Timeline:") &&
     single.text.includes("Beat map (115 BPM)") &&
     single.text.includes("00.00–00.44s [open-cropped]"),
    "singleShot build appends the per-second spec block");
  ok(single.negativeField === single.shotSpec.negatives.join("; ") &&
     single.negativeField.includes("no bent or warped window frames"),
    "singleShot negative field is the element-derived set");
  const multi = PF.build(E, {
    idea: specProbe.idea, trackId: "beauty", model: "kling",
    aspect: "9:16", duration: 8
  });
  ok(!("shotSpec" in multi) && !("shot_spec" in multi.board) &&
     !multi.text.includes("Beat map") &&
     !multi.negativeField.includes("no bent or warped window frames"),
    "default multi-shot build unchanged: no spec block, old negatives");
}

genTests().then(() => {
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.error("Failures:\n" + failures.slice(0, 20).join("\n")); process.exit(1); }
}).catch(e => {
  console.error("genTests crashed:", e);
  process.exit(1);
});
