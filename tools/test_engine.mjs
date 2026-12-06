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
ok(board.shots.every(s => s.cut_point.progress_pct === 50), "all cut points at 50%");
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

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) { console.error("Failures:\n" + failures.slice(0, 20).join("\n")); process.exit(1); }
