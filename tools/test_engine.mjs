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

// 1. Every track x model x aspect x duration x variant -> 16/16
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
          ok(r.lintAfter.score === 16,
            `${track.id}/${model}/${aspect}/${duration}s/${variant} lint=${r.lintAfter.score} missing=${r.lintAfter.missing.join("|")}`);
          ok(r.lintBefore.score < 16, `${track.id} raw idea should score <16, got ${r.lintBefore.score}`);
        }
      }
    }
  }
}
console.log(`track combos tested: ${combos}`);

// 2. Every genre (15) at defaults -> 16/16
for (const gname of E.genre_order) {
  const r = PF.build(E, { idea: "a quiet moment by the sea", genre: gname });
  ok(r.lintAfter.score === 16, `genre ${gname} lint=${r.lintAfter.score} missing=${r.lintAfter.missing.join("|")}`);
}

// 3. Every example idea on its own track -> 16/16 after, <16 before
for (const track of E.tracks) {
  for (const ex of track.examples) {
    const r = PF.build(E, { idea: ex, trackId: track.id });
    ok(r.lintAfter.score === 16, `example "${ex.slice(0, 40)}" lint=${r.lintAfter.score}`);
    ok(r.lintBefore.score < 16, `example raw "${ex.slice(0, 40)}" before=${r.lintBefore.score}`);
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
const st = PF.shareText(E, { idea: "a cat sleeps in a sun patch", trackId: "healing", model: "seedance", aspect: "16:9", duration: 10 }, 1, 16);
ok(st.includes("1 → 16/16") && st.includes("promptforge-studio"), "share text carries score + link");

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
  ok(seg2.lintAfter.score === 16, "continuation: prompt still 16/16");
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
  ok(bare2.lintAfter.score === 16, "continuation: bare prompt still 16/16");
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
  ok(gen.sites.length === 4, "generic offers all four sites");
  const unk = PF.handoffPlan("nope", 1);
  ok(unk.sites.length === 4, "unknown model falls back to generic sites");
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
  ok(mug.lintAfter.score === 16, "mug: fixed-prop prompt still 16/16, missing=" + mug.lintAfter.missing.join("|"));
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
  ok(eng.lintAfter.score === 16, "engaged: still 16/16");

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
  ok(mug2.lintAfter.score === 16, "mug cont: still 16/16");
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
  ok(wrist.lintAfter.score === 16, "force: wrist prompt still 16/16");
  const custom = PF.build(E, { idea: "a dancer spins", trackId: "healing", forceSequence: "custom", forceSequenceText: "toes first: toes -> ankles -> knees -> spine; the spin starts at the floor contact" });
  ok(custom.text.includes("toes first"), "force: custom sequence text used");
  ok(custom.lintAfter.score === 16, "force: custom prompt still 16/16");
  for (const fs of ["ground", "wrist", "breath", "hips"]) {
    const r = PF.build(E, { idea: "a quiet moment by the sea", forceSequence: fs });
    ok(r.lintAfter.score === 16, `force: preset ${fs} lint 16/16`);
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
ok(E.tracks.length === 9, "dance: 9th track registered");
ok(!!E.genres.dance && E.genres.dance.beauty === true, "dance: beauty-tier genre pack");
ok(!!E.shotcard.genre_rigs.dance, "dance: light rig registered");

const danceIdea = "an elegant woman dancing ballet-modern in a sunlit studio";
for (const styleId of Object.keys(PF.danceStyles)) {
  for (const tempoId of Object.keys(PF.danceTempos)) {
    const r = PF.build(E, { idea: danceIdea, trackId: "dance", genre: "dance", model: "seedance", aspect: "9:16", duration: 15, danceStyle: styleId, tempo: tempoId });
    const tag = `dance ${styleId}/${tempoId}`;
    ok(r.lintAfter.score === 16, `${tag}: lint 16/16 (got ${r.lintAfter.score})`);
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
ok(kpop.lintAfter.score === 16, "dance: kpop/kling lint 16/16");

// Force-sequence override still works on top of the dance signature
const wristDance = PF.build(E, { idea: danceIdea, trackId: "dance", genre: "dance", model: "seedance", aspect: "16:9", duration: 15, forceSequence: "wrist" });
ok(wristDance.board.action_signature.force_sequence === PF.forcePresets.wrist, "dance: wrist override replaces force sequence");
ok(/hips/.test(wristDance.board.action_signature.centre_of_gravity), "dance: rest of dance signature survives the override");
ok(wristDance.lintAfter.score === 16, "dance: wrist override lint 16/16");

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
ok(dseg2.lintAfter.score === 16, "dance continuation: lint 16/16");
const badBar = JSON.parse(JSON.stringify(dseg2.board));
badBar.shots[0].choreography.bar = 1;
ok(PF.validateContinuation(dseg1.board, badBar).some(p => /bars break across the seam/.test(p)), "dance validator: seam bar break caught");

// Prop chain still holds under dance
const rose = PF.build(E, { idea: danceIdea, trackId: "dance", genre: "dance", model: "seedance", aspect: "16:9", duration: 15, prop: "a single rose on the studio floor", propFixed: true });
ok(rose.board.grammar.problems.length === 0, "dance+prop: grammar clean");
ok(rose.text.includes("single rose"), "dance+prop: prop lock line present");
ok(rose.lintAfter.score === 16, "dance+prop: lint 16/16");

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
}

genTests().then(() => {
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.error("Failures:\n" + failures.slice(0, 20).join("\n")); process.exit(1); }
}).catch(e => {
  console.error("genTests crashed:", e);
  process.exit(1);
});
