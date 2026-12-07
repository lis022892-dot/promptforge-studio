#!/usr/bin/env python3
"""Generate the site's engine data from the PromptForge Python source.

Anti-drift mechanism: everything the website's prompt engine needs —
genre packs, camera anchors, model dialects + capability cards,
shot-card rigs, lint patterns, storyboard state templates — is read
from the PromptForge package itself (~/workspace/github/promptforge-ai)
by importing it, never hand-copied into this repo. Re-run this script
after every PromptForge release and commit the regenerated files:

    python3 tools/build_data.py

Outputs:
    data/engine.json      canonical generated data (diff-friendly)
    data/engine-data.js   same payload as window.PF_ENGINE, so the
                          site also works from file:// (no fetch)

The only site-owned content in here is the track layer (user-facing
groupings of the 15 genres, example ideas, EN/ZH labels) — the UX
surface. All prompt-engine facts come from the Python package.
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

STUDIO = Path(__file__).resolve().parent.parent
PROMPTFORGE_SRC = Path.home() / "workspace" / "github" / "promptforge-ai" / "src"
PROMPTFORGE_REPO = PROMPTFORGE_SRC.parent

sys.path.insert(0, str(PROMPTFORGE_SRC))

import promptforge  # noqa: E402
from promptforge import cinematic, core, dialects, shotcard  # noqa: E402

# ---------------------------------------------------------------------------
# Site-owned track layer: 8 user-facing tracks over the 15 genres.
# `genre` is the primary pack; `members` are the genres the track's
# chip row highlights. `camera` picks a camera anchor card.
# ---------------------------------------------------------------------------
TRACKS = [
    {
        "id": "healing",
        "name_en": "Healing & Daily Life",
        "name_zh": "治愈日常",
        "blurb_en": "Quiet mornings, small kindnesses, soft light.",
        "blurb_zh": "安静的清晨、小小的温暖、柔和的光。",
        "genre": "healing",
        "members": ["healing", "romance", "travel"],
        "camera": "imax",
        "variant": "none",
        "examples": [
            "a boy rides a bicycle carrying a girl along the sea, Japanese fresh summer",
            "a grandmother waters tomato plants on a small balcony at dawn",
            "a cat sleeps in a sun patch while rain taps the window",
        ],
    },
    {
        "id": "film",
        "name_en": "Film Short",
        "name_zh": "电影短片",
        "blurb_en": "One decisive moment, weathered and physical.",
        "blurb_zh": "一个决定性瞬间，粗粝而真实。",
        "genre": "epic",
        "members": ["epic", "noir", "cyberpunk", "horror"],
        "camera": "imax",
        "variant": "none",
        "examples": [
            "a swordsman crosses a flooded battlefield at dusk",
            "a detective waits under a broken street lamp in the rain",
            "a courier runs through a neon alley with a sealed package",
        ],
    },
    {
        "id": "product",
        "name_en": "Product & Ads",
        "name_zh": "产品广告",
        "blurb_en": "One hero object, tactile materials, honest light.",
        "blurb_zh": "一个主角产品，真实材质，诚实的光。",
        "genre": "product",
        "members": ["product", "tech"],
        "camera": "alexa",
        "variant": "none",
        "examples": [
            "a perfume bottle turns slowly in morning window light",
            "wireless earbuds click into their case on a steel desk",
            "a mechanical watch ticks on a watchmaker's bench",
        ],
    },
    {
        "id": "talking",
        "name_en": "Talking Head & Reviews",
        "name_zh": "口播种草",
        "blurb_en": "Face the lens, prove one claim, hold the look.",
        "blurb_zh": "正对镜头，证明一个观点，眼神不躲。",
        "genre": "education",
        "members": ["education", "tech", "product"],
        "camera": "alexa",
        "variant": "talking-head",
        "examples": [
            "a reviewer holds up a budget microphone and tests it with one sentence",
            "a baker explains why her sourdough failed three times",
            "a cyclist shows the repair kit she carries on every ride",
        ],
    },
    {
        "id": "pov",
        "name_en": "POV & Vlog",
        "name_zh": "POV 第一视角",
        "blurb_en": "Hands in frame, the camera is your eyes.",
        "blurb_zh": "手入画，镜头就是你的眼睛。",
        "genre": "travel",
        "members": ["travel", "sports", "documentary"],
        "camera": "16mm",
        "variant": "pov",
        "examples": [
            "hands open a train window as the coast appears",
            "hands knead dough on a flour-dusted counter",
            "hands untie a small boat at a quiet dock",
        ],
    },
    {
        "id": "explainer",
        "name_en": "Explainer & Tutorials",
        "name_zh": "知识解说",
        "blurb_en": "One idea per shot, shown with real objects.",
        "blurb_zh": "一镜一个知识点，用实物演示。",
        "genre": "education",
        "members": ["education", "tech", "documentary"],
        "camera": "alexa",
        "variant": "none",
        "examples": [
            "a teacher shows why the moon changes shape with a lamp and a ball",
            "an engineer explains how a bridge carries weight with paper clips",
            "a gardener shows how roots find water in a glass jar",
        ],
    },
    {
        "id": "food",
        "name_en": "Food Film",
        "name_zh": "美食",
        "blurb_en": "Steam, texture, heat — appetite without gloss.",
        "blurb_zh": "蒸汽、质感、热气——有食欲，不油腻。",
        "genre": "food",
        "members": ["food"],
        "camera": "alexa",
        "variant": "none",
        "examples": [
            "a cook lifts the lid off a clay pot of stew",
            "hands fold dumplings at a family table",
            "steam rises from a bowl of noodles in a night market",
        ],
    },
    {
        "id": "kids",
        "name_en": "Kids & Family",
        "name_zh": "儿童故事",
        "blurb_en": "Small heroes, safe wonder, cozy endings.",
        "blurb_zh": "小小主角，安全的奇妙，温暖的结尾。",
        "genre": "kids",
        "members": ["kids", "comedy"],
        "camera": "imax",
        "variant": "none",
        "examples": [
            "a small lamb finds a glowing star in the grass",
            "a child builds a cardboard rocket in the living room",
            "a puppy learns to carry a tiny umbrella in the rain",
        ],
    },
]

GENRE_LABELS_ZH = {
    "healing": "治愈", "comedy": "喜剧", "epic": "史诗", "romance": "爱情",
    "product": "产品", "education": "教育", "travel": "旅行", "horror": "恐怖",
    "kids": "儿童", "tech": "科技", "noir": "黑色电影", "cyberpunk": "赛博朋克",
    "documentary": "纪录片", "food": "美食", "sports": "运动",
}


def _git_short(repo: Path) -> str:
    try:
        return subprocess.run(
            ["git", "-C", str(repo), "rev-parse", "--short", "HEAD"],
            capture_output=True, text=True, timeout=10).stdout.strip()
    except Exception:
        return ""


def build() -> dict:
    # --- genres: cinematic packs + core storyboard genre data -----------
    genres = {}
    for name, (tags, flaws, mid, ending, exclusions) in cinematic.GENRE_PACKS.items():
        core_g = core.GENRES.get(name, core.DEFAULT_GENRE)
        genres[name] = {
            "name": name,
            "label_zh": GENRE_LABELS_ZH.get(name, name),
            "tags": tags,
            "flaws": flaws,
            "mid": mid,
            "ending": ending,
            "style_exclusions": [x.strip() for x in exclusions.split(",") if x.strip()],
            "beauty": name in cinematic._BEAUTY_GENRES,
            "style": core_g["style"],
            "camera_moves": core_g["camera"],
            "music": core_g["music"],
        }

    # --- prompt text constants, lifted from _parts so wording cannot drift
    sample = cinematic._parts("sample idea", "healing", 10, "16:9", "imax", None)
    sample_grit = cinematic._parts("sample idea", "epic", 10, "16:9", "imax", None)
    sample_pov = cinematic._parts("sample idea", "travel", 10, "16:9", "16mm", None,
                                   variant="pov")
    sample_talk = cinematic._parts("sample idea", "education", 10, "16:9", "alexa",
                                    None, variant="talking-head")
    sample_char = cinematic._parts("sample idea", "healing", 10, "16:9", "imax",
                                    "{character}")
    constants = {
        "scene": sample["scene"],
        "grade": sample["grade"],
        "colour_palette": sample["colour_palette"],
        "camera_imperfections": sample["camera_imperfections"],
        "quality": sample["quality"],
        "guardrails": cinematic._GUARDRAILS,
        "beauty_guardrails": cinematic._BEAUTY_GUARDRAILS,
        "audio": sample["audio"],
        "camera_motion": sample["camera_motion"],
        "camera_motion_pov": sample_pov["camera_motion"],
        "who": {
            "character": sample_char["who"],
            "pov": sample_pov["who"],
            "talking_head": sample_talk["who"],
            "beauty": sample["who"],
            "plain": sample_grit["who"],
        },
        "reference_scope": sample_char["reference_scope"],
    }

    # --- dialects + capability cards -------------------------------------
    dialect_data = {}
    for name, d in dialects.DIALECTS.items():
        card = dialects.capability_card(name)
        dialect_data[name] = {
            "name": name,
            "display": d.display,
            "min_seconds": d.min_seconds,
            "max_seconds": d.max_seconds,
            "allowed_durations": sorted(d.allowed_durations) if d.allowed_durations else None,
            "aspects": sorted(d.aspects),
            "max_prompt_chars": d.max_prompt_chars,
            "negative_mode": d.negative_mode,
            "negative_field": d.negative_field,
            "notes": list(d.notes),
            "capability": card,
        }

    # --- lint: export the actual patterns from cinematic.py --------------
    def js_pattern(pat) -> str:
        # Strip Python inline flag groups like (?im) — JS RegExp takes
        # flags separately and rejects inline groups.
        import re as _re
        return _re.sub(r"^\(\?[a-z]+\)", "", pat.pattern)

    lint = {
        "checks": [{"name": name, "pattern": js_pattern(pat)}
                   for name, pat in cinematic._CHECKS],
        "functional": [name for name, _ in cinematic._FUNCTIONAL_CHECKS],
        "end_state_pattern": js_pattern(cinematic._END_STATE_RE),
        "start_state_pattern": js_pattern(cinematic._START_STATE_RE),
        "imperative_negative_pattern": js_pattern(cinematic._IMPERATIVE_NEGATIVE),
        "named_negative_pattern": js_pattern(cinematic._NAMED_NEGATIVE),
        "filler_pattern": js_pattern(cinematic._FILLER_RE),
        "anchor_forcing_pattern": js_pattern(cinematic._ANCHOR_FORCING_RE),
        "anchor_native_pattern": js_pattern(cinematic._ANCHOR_NATIVE_RE),
        "moving_material_pattern": js_pattern(cinematic._MOVING_MATERIAL_RE),
        "static_desc_pattern": js_pattern(cinematic._STATIC_DESC_RE),
        "motion_verb_pattern": js_pattern(cinematic._MOTION_VERB_RE),
        "still_duration_pattern": js_pattern(cinematic._STILL_DURATION_RE),
        "fast_cut_pattern": js_pattern(cinematic._FAST_CUT_RE),
        "face_lock_pattern": js_pattern(dialects._FACE_LOCK_DEMAND),
        "negative_section_pattern": js_pattern(dialects._NEGATIVE_SECTION),
        "ref_words_pattern": js_pattern(dialects._REF_WORDS),
        "ref_syntax_pattern": js_pattern(dialects._REF_SYNTAX),
    }

    # --- storyboard state templates from core.py --------------------------
    end0 = core._end_state("{beat}", 0)
    motion_template = end0["motion"].replace(
        core._DIRECTIONS[0], "{direction}").replace(core._SPEEDS[0], "{speed}")
    assert "{direction}" in motion_template and "{speed}" in motion_template
    board = {
        "beats": [{"name": n, "note": note} for n, note in core.BEATS],
        "platforms": core.PLATFORMS,
        "negative": core.NEGATIVE,
        "base_restrictions": core.BASE_RESTRICTIONS,
        "opening_state": core._opening_state(),
        "end_state": {
            "posture_template": end0["posture"],
            "motion_template": motion_template,
            "gaze": end0["gaze"],
            "breath_fabric": end0["breath_fabric"],
            "directions": core._DIRECTIONS,
            "speeds": core._SPEEDS,
        },
    }

    # --- storyboard grammar v2 tables from core.py -----------------------
    grammar = {
        "size_bands": core.SIZE_BANDS,
        "size_labels": core.SIZE_LABELS,
        "size_lens": core.SIZE_LENS,
        "beat_plans": {str(k): [list(p) for p in v] for k, v in core.BEAT_PLANS.items()},
        "beat_moves": core.BEAT_MOVES,
        "beat_move_specs": core.BEAT_MOVE_SPECS,
        "beat_rhythm": core.BEAT_RHYTHM,
        "beat_cut_reasons": core.BEAT_CUT_REASONS,
        "beat_actions": core._BEAT_ACTIONS,
        "azimuth_candidates": core._AZIMUTH_CANDIDATES,
        "action_verbs": [list(v) for v in core._ACTION_VERBS],
        "situations": core.GENRE_SITUATIONS,
        "cut_pcts": [40, 35, 45],
        "suggestions": core.CONTINUATION_SUGGESTIONS,
    }

    return {
        "source": {
            "repo": "lis022892-dot/promptforge-ai",
            "version": promptforge.__version__,
            "commit": _git_short(PROMPTFORGE_REPO),
            "generated_by": "tools/build_data.py (imports the PromptForge package)",
        },
        "tracks": TRACKS,
        "genres": genres,
        "genre_order": list(cinematic.GENRE_PACKS.keys()),
        "cameras": cinematic.CAMERAS,
        "dialects": dialect_data,
        "shotcard": {
            "defect_categories": shotcard.DEFECT_CATEGORIES,
            "defect_quickref": shotcard.DEFECT_QUICKREF,
            "style_anchors": shotcard.STYLE_ANCHORS,
            "genre_rigs": shotcard.GENRE_RIGS,
            "post_note": shotcard.build_shot_card("sample")["post_note"],
            "fill": shotcard.build_shot_card("sample")["lights"]["fill"],
        },
        "constants": constants,
        "lint": lint,
        "board": board,
        "grammar": grammar,
    }


def main() -> int:
    data = build()
    out_dir = STUDIO / "data"
    out_dir.mkdir(exist_ok=True)
    payload = json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True)
    (out_dir / "engine.json").write_text(payload + "\n", encoding="utf-8")
    (out_dir / "engine-data.js").write_text(
        "/* Generated by tools/build_data.py from PromptForge "
        f"v{data['source']['version']} ({data['source']['commit']}). "
        "Do not edit by hand. */\n"
        f"window.PF_ENGINE = {payload};\n",
        encoding="utf-8")
    print(f"engine.json: {len(payload)} bytes, "
          f"{len(data['genres'])} genres, {len(data['tracks'])} tracks, "
          f"{len(data['dialects'])} dialects, source v{data['source']['version']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
