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
groupings of the 32 genres, example ideas, EN/ZH labels) — the UX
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
from promptforge import cameramoves, casebook, cinematic, core, dialects, motion, narrative, realism, shotcard, shotspec, techniques  # noqa: E402

# ---------------------------------------------------------------------------
# Site-owned track layer: 12 user-facing tracks over the 32 genres
# (v1.8 genre expansion; engine.js still injects the dance track
# at runtime for older cached data).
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
        "members": ["healing", "romance", "travel", "pets", "asmr", "nature"],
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
        "members": ["epic", "noir", "cyberpunk", "horror", "wuxia", "scifi", "mystery", "history"],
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
        "members": ["product", "tech", "cars", "home", "beauty", "gaming"],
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
        "members": ["education", "tech", "product", "knowledge", "workplace", "beauty"],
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
        "members": ["travel", "sports", "documentary", "nature", "cars"],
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
        "members": ["education", "tech", "documentary", "knowledge", "history"],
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
        "members": ["kids", "comedy", "pets"],
        "camera": "imax",
        "variant": "none",
        "examples": [
            "a small lamb finds a glowing star in the grass",
            "a child builds a cardboard rocket in the living room",
            "a puppy learns to carry a tiny umbrella in the rain",
        ],
    },
    {
        "id": "drama",
        "name_en": "Short Drama",
        "name_zh": "剧情短剧",
        "blurb_en": "One reversal per scene, cliffhanger energy.",
        "blurb_zh": "一集一个反转，结尾留钩子。",
        "genre": "drama",
        "members": ["drama", "romance", "workplace", "mystery"],
        "camera": "alexa",
        "variant": "none",
        "examples": [
            "a hidden heir slides a signed contract across the boardroom table",
            "the intern everyone ignored reveals she owns the company",
            "a wronged wife returns three years later, unrecognisable",
        ],
    },
    {
        "id": "history",
        "name_en": "History & Wuxia",
        "name_zh": "历史武侠",
        "blurb_en": "Kingdoms, maps and blades — one life against an era.",
        "blurb_zh": "江山、地图与刀剑——一人对一个时代。",
        "genre": "history",
        "members": ["history", "wuxia", "epic", "documentary"],
        "camera": "imax",
        "variant": "none",
        "examples": [
            "a Tang dynasty general studies a campaign map by lamplight",
            "a wuxia swordsman crosses a misty stone bridge at dawn",
            "a strategist watches the stars and seals a fire-attack plan",
        ],
    },
    {
        "id": "pets",
        "name_en": "Pets & Calm",
        "name_zh": "萌宠解压",
        "blurb_en": "Animal point of view, sound-first calm.",
        "blurb_zh": "宠物视角，声音先行的治愈。",
        "genre": "pets",
        "members": ["pets", "asmr", "nature", "healing"],
        "camera": "alexa",
        "variant": "none",
        "examples": [
            "a kitten discovers a sun patch on the living room floor",
            "milk waves fold and settle in slow motion, sound first",
            "a puppy carries a tiny umbrella through gentle rain",
        ],
    },
    {
        "id": "beauty",
        "name_en": "Beauty & Life",
        "name_zh": "美妆生活",
        "blurb_en": "Skin-true beauty, strong bodies, rooms reborn.",
        "blurb_zh": "真实肤感、力量感身体、房间新生。",
        "genre": "beauty",
        "members": ["beauty", "fitness", "home", "music", "dance"],
        "camera": "alexa",
        "variant": "none",
        "examples": [
            "a five-minute morning makeup routine at a bright vanity",
            "the last rep of a squat set, chalk dust in the light",
            "a small studio room becomes a calm home in one weekend",
        ],
    },
]

GENRE_LABELS_ZH = {
    "healing": "治愈", "comedy": "喜剧", "epic": "史诗", "romance": "爱情",
    "product": "产品", "education": "教育", "travel": "旅行", "horror": "恐怖",
    "kids": "儿童", "tech": "科技", "noir": "黑色电影", "cyberpunk": "赛博朋克",
    "documentary": "纪录片", "food": "美食", "sports": "运动", "dance": "舞蹈",
    "history": "历史科普", "drama": "剧情短剧", "pets": "萌宠", "asmr": "解压",
    "beauty": "美妆穿搭", "wuxia": "武侠古装", "fitness": "健身",
    "knowledge": "知识口播", "mystery": "悬疑推理", "scifi": "科幻",
    "home": "家居装修", "cars": "汽车", "music": "音乐MV", "nature": "自然风光",
    "workplace": "职场", "gaming": "游戏",
}


def _git_short(repo: Path) -> str:
    import os
    override = os.environ.get("PROMPTFORGE_SOURCE_COMMIT", "").strip()
    if override:
        return override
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

    # --- narrative beat layer (v1.7) from narrative.py -------------------
    # Templates are extracted by probing build_narrative /
    # narrative_prompt_line with sentinel values, so wording stays
    # single-sourced in the Python package. Numeric rule parameters
    # mirror literals inside narrative.py (choose_shape thresholds,
    # N1-N5 windows/penalties, reward timing); the JS/Python parity
    # fixture (tools/narrative_fixture.json) fails loudly if they drift.
    def _probe(idea, genre):
        return narrative.build_narrative(
            idea, genre, "SUBJECT", "", ["Hook", "Turn", "Payoff"],
            [0.0, 3.0, 6.0], [3.0, 3.0, 4.0], 10.0)

    kisho_n, kisho_f = _probe("a quiet morning by the sea", "healing")
    spine_n, spine_f = _probe("a swordsman duels at dawn", "epic")
    assert kisho_n["shape"] == "kishotenketsu" and spine_n["shape"] != "kishotenketsu"

    def _tmpl(text, *pairs):
        for old, new in pairs:
            assert old in text, f"template probe drift: {old!r} not in {text!r}"
            text = text.replace(old, new)
        return text

    _k_seed = narrative._GENRE_SEEDS["healing"]
    _s_seed = narrative._GENRE_SEEDS["epic"]
    _reframe_tail = " ".join(kisho_n["reframe"].split(": ")[-1].split()[:6])
    _turn_tail = _s_seed[6].split(" and ")[-1]
    _goal4 = " ".join(_s_seed[2].split()[:4])
    _obstacle4 = " ".join(_s_seed[3].split()[:4])
    _turn4 = " ".join(_s_seed[6].split()[:4])
    _turn_field = next(f for f in spine_f if f["beat_role"] == "turn")

    def _prompt_probe(causal, before, after, reward=""):
        return narrative.narrative_prompt_line({
            "beat_role": "attempt", "causal_link": causal,
            "value_before": before, "value_after": after,
            "value_name": "x", "micro_reward": reward})

    _causal_phrases = {}
    for _c in narrative.CAUSAL_LINKS:
        _line = _prompt_probe(_c, "-", "-")
        _causal_phrases[_c] = _line.split("; ", 1)[1].split(". Value held:")[0]
    _flip_line = _prompt_probe("but", "-", "+")
    _flip_tmpl = _tmpl(
        _flip_line.split(_causal_phrases["but"], 1)[1].split(". Value held:")[0],
        ("(x -->+)", "({value_name} {value_before}->{value_after})"))
    _reward_line = _prompt_probe("therefore", "-", "-", "REWARD")
    _reward_tmpl = _tmpl(
        _reward_line.split(_causal_phrases["therefore"], 1)[1].split(". Value held:")[0],
        ("REWARD", "{reward}"))
    _base_line = _prompt_probe("therefore", "-", "-")
    _held_tmpl = _tmpl(_base_line.split("Value held: ", 1)[1],
                       ("x -->-.", "{value_name} {value_before}->{value_after}."))

    narrative_data = {
        "shapes": list(narrative.SHAPES),
        "beat_roles": list(narrative.BEAT_ROLES),
        "causal_links": list(narrative.CAUSAL_LINKS),
        "value_signs": list(narrative.VALUE_SIGNS),
        "segments": list(narrative.SEGMENTS),
        "kishotenketsu_genres": sorted(narrative._KISHOTENKETSU_GENRES),
        "kishotenketsu_cues_pattern": narrative._KISHOTENKETSU_CUES.pattern,
        "genre_seeds": {
            name: {"value_name": s[0], "start_sign": s[1], "goal": s[2],
                   "obstacle": s[3], "need": s[4], "stakes": s[5], "turn": s[6]}
            for name, s in narrative._GENRE_SEEDS.items()
        },
        "role_rewards": narrative._ROLE_REWARDS,
        "role_gap": narrative._ROLE_GAP,
        "templates": {
            "kisho_reframe": kisho_n["reframe"],
            "kisho_turn": kisho_n["turn"],
            "kisho_final_image": _tmpl(kisho_n["final_image"], ("SUBJECT", "{subject}")),
            "kisho_opening_image": _tmpl(kisho_n["opening_image"], ("SUBJECT", "{subject}")),
            "kisho_story_sentence": _tmpl(
                kisho_n["story_sentence"], ("SUBJECT", "{subject}"),
                (_reframe_tail, "{reframe_tail}")),
            "final_image": _tmpl(spine_n["final_image"], ("SUBJECT", "{subject}"),
                                 (_turn_tail, "{turn_tail}")),
            "opening_image": _tmpl(spine_n["opening_image"], ("SUBJECT", "{subject}"),
                                   (_s_seed[2], "{goal}")),
            "story_sentence": _tmpl(
                spine_n["story_sentence"], ("SUBJECT", "{subject}"),
                (_goal4, "{goal4}"), (_obstacle4, "{obstacle4}"),
                (_turn4, "{turn4}")),
            "want": _tmpl(kisho_n["want"], ("SUBJECT", "{subject}"),
                          (_k_seed[2], "{goal}")),
            "need": _tmpl(kisho_n["need"], ("SUBJECT", "{subject}"),
                          (_k_seed[4], "{need}")),
            "stakes": _tmpl(kisho_n["stakes"], (_k_seed[5], "{stakes}")),
            "open_loop": _tmpl(spine_n["hook"]["open_loop"],
                               ("SUBJECT", "{subject}"), (_s_seed[2], "{goal}")),
            "open_loop_kisho": kisho_n["hook"]["open_loop"],
            "turn_question": _turn_field["open_question"],
            "prompt_line": {
                "prefix": _tmpl(_base_line.split(_causal_phrases["therefore"])[0],
                                ("attempt", "{role}")),
                "causal": _causal_phrases,
                "flip": _flip_tmpl,
                "reward": _reward_tmpl,
                "value_held": _held_tmpl,
            },
        },
        # Rule parameters mirrored from narrative.py literals; guarded
        # by the parity fixture (regenerate after Python rule changes).
        "shape_rules": {
            "single_reversal_max_seconds": 12,
            "single_reversal_max_shots": 2,
            "story_circle_min_seconds": 40,
            "story_circle_min_shots": 7,
        },
        "role_sequences": {
            "kishotenketsu": ["setup", "attempt", "attempt"],
            "default": ["want", "obstacle", "attempt", "attempt"],
            "seg1": ["want", "obstacle"],
            "turn_target_pct": 0.55,
        },
        "subject_verbs": ["rides", "walks", "runs", "duels", "watches",
                          "drinks", "shares", "juggles", "dances", "sings",
                          "plays", "carries", "holds", "looks", "stands",
                          "sits"],
        "subject_scan_words": 6,
        "subject_keep_words": 4,
        "reward_timing": {"first_max_s": 1.2, "first_frac": 0.25,
                          "step_s": 4.5, "min_remaining_s": 5.0},
        "want_progress": {"base": 0.1, "span": 0.35, "turn": 0.7,
                          "post_span": 0.3},
        "check": {
            "sentence_unit_limit": 60,
            "similarity_threshold": 0.8,
            "turn_window": [0.40, 0.75],
            "turn_position_frac": 0.25,
            "single_shot_turn_frac": 0.5,
            "causal_ratio_min": 0.6,
            "first_reward_max_s": 3.0,
            "reward_gap_max_s": 6.0,
            "obstacle_first_max_pct": 0.25,
            "dead_shot_error_min": 2,
            "dim_max": 25,
            "error_penalty": 12,
            "warning_penalty": 5,
            "token_stopwords": ["the", "and", "with", "from", "that",
                                "this", "into", "one", "for", "are", "its",
                                "her", "his", "she", "him", "they"],
            "token_word_pattern": "[a-z][a-z'-]{2,}",
            "cjk_pattern": "[一-鿿]",
            "sentence_word_pattern": "[A-Za-z][A-Za-z'-]*",
            "cjk_unit_weight": 1,
            "word_unit_weight": 3,
        },
    }

    # --- output shelf (v2.0): see finished work before installing -------
    # Case cards come from the casebook (titles, evidence verdicts and
    # measured metrics are package facts, never retyped here). Poster
    # mapping is site-owned UX like TRACKS, but strict: only cases
    # whose actual film ships in assets/showcase get a poster; the
    # rest render as labelled placeholder cards so the shelf never
    # shows one film's frame under another film's metrics.
    shelf_posters = {
        "tibetan-girl-documentary": "tibetan-girl",
        "mug-table-continuity": "mug-table",
        "milk-wave-slow-motion": "milk-wave",
        "chinese-dance-watersleeve": "watersleeve",
        "tibetan-pov-golden-mountain": "tibetan-pov",
        "cafe-morning-dialogue": "cafe-morning",
    }
    shelf_cases = []
    for summary in casebook.list_cases():
        case = casebook.load_case(summary["id"])
        stem = shelf_posters.get(case["id"])
        poster = video = None
        if stem:
            poster_path = STUDIO / "assets" / "showcase" / f"{stem}.jpg"
            video_path = STUDIO / "assets" / "showcase" / f"{stem}.mp4"
            if poster_path.is_file():
                poster = f"assets/showcase/{stem}.jpg"
            if video_path.is_file():
                video = f"assets/showcase/{stem}.mp4"
        shelf_cases.append({
            "id": case["id"],
            "title": case["title"],
            "genres": case["genres"],
            "tags": case["tags"],
            "evidence_verdict": case["evidence"]["verdict"],
            "metrics": {k: str(v) for k, v in
                        case["evidence"]["metrics"].items()},
            "poster": poster,
            "video": video,
            "placeholder": poster is None,
        })

    shelf_looks = [{
        "id": lk["id"],
        "name": lk["name"],
        "description": lk["description"],
        "palette": lk["palette"],
        "genres": lk["genres"],
    } for lk in motion.list_looks()]

    category_labels_zh = {
        "hook-title": "Hook 标题",
        "data-chart": "数据图表",
        "chapter-card": "转场章节卡",
        "product-ui": "产品 UI",
        "steps-proof": "步骤证明",
        "end-cta": "结尾 CTA",
    }
    shelf_categories = []
    for cat in motion.CATEGORIES:
        templates = motion.list_templates(cat)
        shelf_categories.append({
            "id": cat,
            "label_zh": category_labels_zh[cat],
            "count": len(templates),
            "templates": [t["id"] for t in templates],
        })

    # A real match table, computed by the package at build time from
    # a probe storyboard — the shelf shows actual v2.0 output, and
    # regenerating after any matcher change updates it with zero
    # hand-written rows.
    probe_idea = ("a free local tool turns one line into a "
                  "storyboard in seconds")
    probe_board = core.make_storyboard(
        probe_idea, total_seconds=30, shots=5, genre="tech")
    shelf_motion_sample = {
        "idea_en": probe_idea,
        "idea_zh": "一个免费的本地工具，一句话几秒出分镜",
        "table": motion.match_motion(probe_board),
    }

    # Motion design layer (v2.1): quantified timing tables straight
    # from the package — personalities, easings, springs, emotion
    # map, genre defaults and the lint budgets — plus the probe
    # board's own stamped personality and one shot spec, so the
    # site can show real v2.1 output with zero hand-written rows.
    motion_design = {
        "personalities": motion.list_personalities(),
        "easings": motion.EASINGS,
        "springs": motion.SPRINGS,
        "emotions": motion.EMOTIONS,
        "genre_personality": motion.GENRE_PERSONALITY,
        "direction_rules": motion.DIRECTION_RULES,
        "overshoot_budgets_pct": motion.OVERSHOOT_BUDGETS_PCT,
        "stagger_total_max_ms": motion.STAGGER_TOTAL_MAX_MS,
        "secondary_motion": motion.SECONDARY_MOTION,
        "anticipation": motion.ANTICIPATION,
        "follow_through_delay_ms": motion.FOLLOW_THROUGH_DELAY_MS,
        "exit_ratio": motion.EXIT_RATIO,
        "probe_personality": probe_board["motion_personality"],
        "probe_shot_spec": probe_board["shots"][0]["motion_design"],
        "probe_prompt_sentence": motion.motion_prompt_text(
            probe_board["shots"][0]["motion_design"]),
        # v2.5 motion vocabulary: stagger orchestration, inertia
        # fling generator and the duration+bounce spring form, with
        # probe outputs pinning JS/Python parity.
        "stagger": {
            "from": list(motion.STAGGER_FROM),
            "when": list(motion.STAGGER_WHEN),
            "budgets_ms": motion.STAGGER_BUDGETS_MS,
            "probe": motion.stagger_spec(80, 5, "center"),
        },
        "inertia": {
            **motion.INERTIA,
            "probe": motion.inertia_spec(120),
        },
        "spring_bounce": {
            "range": [-1, 1],
            "zeta_map": {"%g" % b: motion.bounce_to_zeta(b)
                         for b in (-0.5, 0.0, 0.3, 0.8)},
            "probe": motion.duration_spring(0.6, 0.3),
        },
    }

    shelf = {
        "cases": shelf_cases,
        "looks": shelf_looks,
        "categories": shelf_categories,
        "motion_sample": shelf_motion_sample,
        "template_total": len(motion.TEMPLATES),
    }

    # Realism layer (v2.4): process packs, anti-fake clauses, the
    # fake-tell screen patterns and repair sentences — all read
    # from realism.py so the site engine and the package can never
    # drift. Probe outputs pin JS/Python parity in test_engine.mjs.
    _fake_probe = ("A beautiful woman sits at a perfectly arranged "
                   "vanity display. She presses a powder puff to her "
                   "cheek and instantly becomes fully made up, a "
                   "saturated pink patch on each cheek, a small cloud "
                   "of powder rising. Split screen panels show her "
                   "face from three angles.")
    _real_probe = ("She tucks her hair behind her ear and holds a "
                   "small round mirror up. The puff is tapped twice "
                   "into the compact, excess knocked off on the edge. "
                   "Quick light pats along the cheekbone: the first "
                   "pass is barely visible, colour builds gradually "
                   "and feathers out with no visible edge, sheen "
                   "continues across the blush like blood colour "
                   "under the skin. She checks the mirror, compares "
                   "both sides and matches the other cheek. The "
                   "vanity is slightly untidy, a scuffed compact case "
                   "in frame. Light list is exhaustive: one soft key "
                   "only. Contact briefly compresses the cheek; she "
                   "settles with an exhale.")
    realism_data = {
        "threshold": realism.REALISM_THRESHOLD,
        "packs": {
            key: {
                "label_en": pack["label_en"],
                "label_zh": pack["label_zh"],
                "cues": pack["cues"],
                "chain": {part: pack[part] for part in
                          ("prep", "load", "contact", "build",
                           "check", "material")},
            }
            for key, pack in realism.PROCESS_PACKS.items()
        },
        "generic_chain": realism._GENERIC_PROCESS,
        "anti_fake": realism._ANTI_FAKE_CLAUSES,
        "compact": realism._COMPACT_REALISM,
        "checks": [
            {"name": name, "pattern": js_pattern(pat), "repair": sentence,
             "compact_repair": realism._COMPACT_REPAIRS[name]}
            for name, pat, sentence in realism._REALISM_CHECKS
        ],
        "penalties": [
            {"name": name, "pattern": js_pattern(pat), "cost": cost}
            for name, pat, cost in realism._PENALTIES
        ],
        "prop_pattern": js_pattern(realism._PROP_RE),
        "one_sided_pattern": r"cheek|one side|left|right|单侧|一侧|左|右",
        "probe": {
            "makeup_block": realism.realism_block(
                "a makeup transformation with a powder puff and blush"),
            "fake_score": realism.realism_score(_fake_probe,
                                                "makeup transformation"),
            "real_score": realism.realism_score(_real_probe,
                                                "makeup transformation"),
        },
        # v2.5 physics vocabulary: quantified gravity / restitution
        # / friction / damping bands plus the package's own default
        # spec and prompt sentence, so the site's physics line is
        # package wording, never retyped.
        "physics": {
            "gravity_ms2": realism._PHYSICS["gravity_ms2"],
            "gravity_scale": realism._PHYSICS["gravity_scale"],
            "restitution_bands": realism.RESTITUTION_BANDS,
            "friction_bands": realism.FRICTION_BANDS,
            "damping_feel": realism.DAMPING_FEEL,
            "body_types": realism._PHYSICS["body_types"],
            "note": realism._PHYSICS["note"],
            "default_spec": realism.physics_spec(),
            "default_text": realism.physics_prompt_text(
                realism.physics_spec()),
        },
    }

    # Parametric camera table (v2.5): focal<->FOV bands from the
    # package's filmGauge model, plus probe spec texts and the
    # per-anchor camera lines the package itself generates, so the
    # site's lens-spec sentence can be parity-checked.
    focal_table = {
        "film_gauge": cameramoves._FOCAL_DATA["film_gauge"],
        "sensor_mm": {"width": 36, "height": 24},
        "damping_factor_default": cameramoves.DAMPING_FACTOR_DEFAULT,
        "bands": cameramoves.FOCAL_BANDS,
        "note": cameramoves._FOCAL_DATA["note"],
        "probe": {
            "dolly_text": cameramoves.camera_spec_text(
                cameramoves.build_camera_spec(
                    focal_mm=35, dolly={"from_m": 3.0, "to_m": 1.8})),
            "zoom_text": cameramoves.camera_spec_text(
                cameramoves.build_camera_spec(
                    focal_mm=50, zoom={"from_x": 1.0, "to_x": 1.6})),
            "anchor_lines": {
                name: cinematic._parts(
                    "sample idea", "healing", 10, "16:9", name,
                    None)["camera_line"]
                for name in cinematic.CAMERAS
            },
        },
    }
    cameras_payload = dict(cinematic.CAMERAS)
    cameras_payload["focal_table"] = focal_table

    # Single-shot spec layer (v2.6): named camera trajectories with
    # phase definitions, element -> negative mapping, cue tables,
    # light zones and the segment-band parameters — all read from
    # shotspec.py so the site engine and the package can never
    # drift. Trajectory/element order is semantically load-bearing
    # (first cue match wins; negatives in canonical order), and the
    # payload is serialised with sort_keys, so explicit order
    # arrays ride along. Probe outputs pin JS/Python parity in
    # test_engine.mjs.
    _spec_probe_idea = (
        "young woman hotel room window selfie, black crop top and "
        "grey jeans, phone swings down to her hand on the "
        "waistband then arcs back to her face")
    _spec_probe = shotspec.shot_spec(_spec_probe_idea, 8, bpm=115)
    shotspec_data = {
        "segment_min_s": shotspec.SEGMENT_MIN_S,
        "segment_max_s": shotspec.SEGMENT_MAX_S,
        "segment_target_s": shotspec._SEGMENT_TARGET_S,
        "snap_tolerance_s": shotspec._SNAP_TOLERANCE_S,
        "snap_band": list(shotspec._SNAP_BAND),
        "default_trajectory": shotspec.DEFAULT_TRAJECTORY,
        "default_bpm": shotspec.DEFAULT_BPM,
        "generic_negatives": shotspec.GENERIC_NEGATIVES,
        "element_order": list(shotspec.ELEMENT_NEGATIVES),
        "element_negatives": shotspec.ELEMENT_NEGATIVES,
        "element_cues": {k: list(v) for k, v in
                         shotspec._ELEMENT_CUES.items()},
        "indoor_cues": list(shotspec.INDOOR_CUES),
        "person_nouns": list(shotspec._PERSON_NOUNS),
        "light_zones": shotspec._LIGHT_ZONES,
        "trajectory_order": list(shotspec.TRAJECTORIES),
        "trajectories": {
            name: {
                "label": traj["label"],
                "cues": list(traj["cues"]),
                "elements": list(traj["elements"]),
                "phases": [
                    {**phase, "roll": list(phase["roll"])}
                    for phase in traj["phases"]
                ],
            }
            for name, traj in shotspec.TRAJECTORIES.items()
        },
        "probe": {
            "idea": _spec_probe_idea,
            "seconds": 8,
            "bpm": 115,
            "spec": _spec_probe,
            "text": shotspec.format_shot_spec(_spec_probe),
            "findings": shotspec.validate_shot_spec(_spec_probe),
        },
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
        "cameras": cameras_payload,
        "techniques": techniques.list_techniques(),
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
        "narrative": narrative_data,
        "shelf": shelf,
        "motion_design": motion_design,
        "realism": realism_data,
        "shotspec": shotspec_data,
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
