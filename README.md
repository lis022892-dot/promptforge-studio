# PromptForge Studio

**One line in, a shootable AI video prompt out.**

PromptForge Studio does one job: it takes a rough direction — "a boy rides a bicycle carrying a girl along the sea" — and rebuilds it as a production-grade AI video prompt. Pick a track, pick your generator, and the engine writes the five-stage prompt, scores it against a 16-point checklist, and checks it against your model's documented limits.

**Live demo:** https://lis022892-dot.github.io/promptforge-studio/

![PromptForge Studio desktop](docs/screenshot-desktop.png)

## What you get

- **8 tracks** — Healing & Daily Life, Film Short, Product & Ads, Talking Head & Reviews, POV & Vlog, Explainer & Tutorials, Food Film, Kids & Family — over 15 genre packs you can fine-tune.
- **Five-stage prompts** — core theme → character & scene (named light list before the imperfection list, shot-card discipline) → real camera/lens anchor → camera rules → per-second beats chained by named snapshots (SNAP-00 → SNAP-03) with 50% action cut points and a quiet held ending.
- **16-point checklist** — every output is scored item by item (camera body, lens, focal length, imperfections, beats, movement rule, quiet ending, audio rule, text guardrail, aspect, camera imperfections, style exclusions, cut points, named negatives, end-state chain, no filler words). Your raw line is scored too, so the gap is visible.
- **Model dialects** — Seedance, Kling, Veo and Sora are validated against their documented input surfaces: duration windows, aspect support, prompt caps, separate negative fields, face-lock routing (Veo/Sora multi-shot face-lock routes to Seedance). Warnings, never silent rewrites.
- **Variants** — standard, strict first-person POV, talking-head with lip-synced dialogue; optional character lock (`@C01`) with reference-scope discipline.
- **Exports** — copy, `.txt`, and a PromptForge storyboard `.json` (shots with start/end states, snapshot ids, cut points, restrictions) that feeds the [PromptForge CLI](https://github.com/lis022892-dot/promptforge-ai) for QC, subtitles and batch work.
- **Share card** — a 1200×630 card plus ready-to-post X text. Your prompt advertises itself.

Free, no API key, no account. Everything runs in your browser; recent polishes stay in local storage only. The same input always produces the same prompt.

## How the data stays in sync

The site's engine data is **generated from the PromptForge Python package**, never hand-copied:

```bash
python3 tools/build_data.py   # reads ~/workspace/github/promptforge-ai/src/promptforge
```

`tools/build_data.py` imports `promptforge.cinematic`, `promptforge.dialects`, `promptforge.shotcard` and `promptforge.core`, and emits `data/engine.json` (genre packs, camera anchors, dialects + capability cards, shot-card rigs, lint patterns, storyboard state templates) plus `data/engine-data.js` (the same payload as a script, so the site also works from `file://`). Re-run it after every PromptForge release and commit the regenerated files.

`engine.js` is a JavaScript port of the Python builder/validator. `tools/test_engine.mjs` exercises the shipped logic headlessly — every track × model × aspect × duration × variant combination must score 16/16:

```bash
node tools/test_engine.mjs   # 2,269 assertions
```

## Run locally

```bash
python3 -m http.server 8000
# open http://127.0.0.1:8000 — or just open index.html (file:// works)
```

## The bigger toolkit

This site is the front door. The full open-source toolkit — storyboard generation, frame QC, WhisperX subtitles, skill safety checks, MCP server — lives at [PromptForge AI](https://github.com/lis022892-dot/promptforge-ai) (`pip install promptforge-video`).

## License

MIT — see [LICENSE](LICENSE). Prompt data and method from PromptForge AI (MIT).
