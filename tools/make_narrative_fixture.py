#!/usr/bin/env python3
"""Generate tools/narrative_fixture.json — Python-computed expected
outputs for the JS narrative port (engine.js narrativeCheck /
buildNarrative). tools/test_engine.mjs replays every case against the
JS implementation and compares scores, verdicts, findings (rule,
severity, shot, message verbatim) and metrics.

Regenerate after any narrative.py rule/template change:

    python3 tools/build_data.py          # refresh engine.json first
    python3 tools/make_narrative_fixture.py

Optional: if tools/js_boards.json exists (boards dumped from the JS
engine), those boards are included as check cases too, so boards the
Studio actually generates are verified against Python's checker.
Dump them with:

    node -e "const PF=require('./engine.js');const E=require('./data/engine.json');\
const cases=[['js_healing_15s',{idea:'a boy rides a bicycle carrying a girl along the sea',trackId:'healing',duration:15}],\
['js_epic_20s',{idea:'a swordsman crosses a flooded battlefield at dusk',trackId:'film',duration:20}],\
['js_dance_15s',{idea:'an elegant woman dancing ballet-modern in a sunlit studio',trackId:'dance',genre:'dance',duration:15,aspect:'9:16'}]];\
require('fs').writeFileSync('tools/js_boards.json',JSON.stringify(cases.map(([name,o])=>({name,board:PF.build(E,o).board})),null,1))"
"""
from __future__ import annotations

import copy
import importlib.util
import json
import sys
from pathlib import Path

STUDIO = Path(__file__).resolve().parent.parent
PF_SRC = Path.home() / "workspace" / "github" / "promptforge-ai" / "src"
sys.path.insert(0, str(PF_SRC))

from promptforge.core import make_continuation, make_storyboard  # noqa: E402
from promptforge.narrative import (  # noqa: E402
    build_narrative, choose_shape, narrative_check, narrative_prompt_line,
    retell_sentence, sentence_units, text_similarity)

# Reuse the Python test suite's two reference structures verbatim.
_spec = importlib.util.spec_from_file_location(
    "test_narrative", PF_SRC.parent / "tests" / "test_narrative.py")
_tn = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_tn)


def expected_report(board: dict) -> dict:
    r = narrative_check(copy.deepcopy(board))
    return {
        "verdict": r["verdict"], "score": r["score"], "blocked": r["blocked"],
        "dimensions": r["dimensions"],
        "findings": r["findings"],
        "metrics": r["metrics"],
        "top_fixes": r.get("top_fixes", []),
        "retell": r["retell"],
        "story_sentence": r.get("story_sentence", ""),
        "shape": r.get("shape", ""),
    }


def check_case(name: str, board: dict) -> dict:
    return {"name": name, "board": board, "expected": expected_report(board)}


def build_case(name: str, idea: str, genre: str, subject: str,
               beats: list[str], starts: list[float],
               durations: list[float], total: float,
               segment: str = "full", inherited=None,
               prev_seconds: float = 0.0) -> dict:
    narrative, fields = build_narrative(
        idea, genre, subject, "", beats, starts, durations, total,
        segment=segment, inherited=copy.deepcopy(inherited),
        prev_seconds=prev_seconds)
    return {
        "name": name,
        "input": {"idea": idea, "genre": genre, "subject": subject,
                  "beats": beats, "starts": starts, "durations": durations,
                  "total_seconds": total, "segment": segment,
                  "inherited": inherited, "prev_seconds": prev_seconds},
        "expected": {"narrative": narrative, "fields": fields},
    }


def main() -> int:
    cafe = _tn._cafe_board()
    seaside = _tn._seaside_board()

    gen_healing = make_storyboard(
        "a girl drinks coffee in morning light", total_seconds=15, shots=3,
        genre="healing")
    gen_epic = make_storyboard(
        "a swordsman duels on a flooded battlefield at dusk",
        total_seconds=20, shots=5, genre="epic")
    gen_circle = make_storyboard(
        "a courier crosses the neon city with a sealed package",
        total_seconds=45, shots=8, genre="cyberpunk")
    gen_single = make_storyboard(
        "a perfume bottle turns in window light", total_seconds=8, shots=1,
        genre="product")
    seg1 = make_storyboard(
        "a boy rides a bicycle carrying a girl along the sea",
        total_seconds=15, shots=3, genre="healing",
        narrative_segment="seg1")
    seg2 = make_continuation(
        seg1, "they stop at a small seaside cafe and share a drink",
        total_seconds=15, shots=3)
    after_turn = make_continuation(
        gen_healing, "the light warms as they linger over a second cup",
        total_seconds=10, shots=3)

    def mut(board, fn):
        b = copy.deepcopy(board)
        fn(b)
        return b

    def turn_idx(b):
        return next(i for i, s in enumerate(b["shots"])
                    if s.get("beat_role") == "turn")

    check_cases = [
        check_case("cafe_positive", cafe),
        check_case("seaside_counterexample", seaside),
        check_case("no_narrative_block",
                   mut(cafe, lambda b: b.pop("narrative"))),
        check_case("no_beat_roles", mut(
            cafe, lambda b: [s.pop("beat_role", None) for s in b["shots"]])),
        check_case("generated_healing_kisho", gen_healing),
        check_case("generated_epic_spine", gen_epic),
        check_case("generated_story_circle", gen_circle),
        check_case("generated_single_shot", gen_single),
        check_case("seg1_gap_open", seg1),
        check_case("seg2_closes_gap", seg2),
        check_case("continuation_after_turn", after_turn),
        check_case("turn_too_early", mut(gen_epic, lambda b: (
            b["shots"][turn_idx(b)].update(start=0.5, seconds=2.0)))),
        check_case("turn_too_late", mut(gen_epic, lambda b: (
            b["shots"][turn_idx(b)].update(start=18.0, seconds=2.0)))),
        check_case("two_turns", mut(gen_epic, lambda b: (
            b["shots"][0].update(beat_role="turn")))),
        check_case("turn_no_flip", mut(gen_epic, lambda b: (
            b["shots"][turn_idx(b)].update(
                value_after=b["shots"][turn_idx(b)]["value_before"])))),
        check_case("setup_orphan_close_beat_wrong", mut(cafe, lambda b: (
            b["narrative"]["hook"].update(close_beat=2)))),
        check_case("payoff_unearned", mut(cafe, lambda b: (
            b["shots"][0].update(setup_ref=""),
            b["narrative"].update(setups=[])))),
        check_case("loop_never_closed", mut(cafe, lambda b: (
            b["shots"][2].update(payoff_ref="")))),
        check_case("dead_shots_two", mut(gen_epic, lambda b: [
            s.update(causal_link="and_then", value_after=s["value_before"],
                     beat_role="attempt")
            for s in b["shots"][1:3]])),
        check_case("mirror_no_shared_subject", mut(cafe, lambda b: (
            b["narrative"].update(
                final_image="a lighthouse on a cliff above dark water")))),
        check_case("mirror_no_flip", mut(cafe, lambda b: (
            b["shots"][2].update(value_after="-")))),
        check_case("late_first_reward", mut(cafe, lambda b: [
            s.update(micro_reward_times=[t + 5.0 for t in s["micro_reward_times"]])
            for s in b["shots"]])),
        check_case("no_reward_at_all", mut(cafe, lambda b: [
            s.update(micro_reward="", micro_reward_times=[])
            for s in b["shots"]])),
        check_case("causal_ratio_low", mut(gen_epic, lambda b: [
            s.update(causal_link="and_then") for s in b["shots"]])),
        check_case("spine_copypaste", mut(gen_epic, lambda b: (
            b["narrative"].update(want=b["narrative"]["obstacle"])))),
        check_case("spine_missing_turn", mut(gen_epic, lambda b: (
            b["narrative"].update(turn="")))),
        check_case("spine_missing_need", mut(gen_epic, lambda b: (
            b["narrative"].update(need="")))),
        check_case("long_story_sentence", mut(cafe, lambda b: (
            b["narrative"].update(story_sentence=(
                "a girl at a cafe in the morning light with a man "
                "across the table and the light was the point of the "
                "whole ordinary morning all along"))))),
        check_case("reward_gap_wide", mut(cafe, lambda b: (
            b["shots"][1].update(micro_reward_times=[9.5]),
            b["shots"][2].update(micro_reward_times=[10.5])))),
        check_case("obstacle_late", mut(gen_epic, lambda b: [
            s.update(obstacle_intro=False,
                     beat_role=("attempt" if s["beat_role"] == "obstacle"
                                else s["beat_role"]))
            for s in b["shots"]])),
        check_case("first_shot_not_hook", mut(cafe, lambda b: (
            b["shots"][0].update(beat_role="setup"),
            b["narrative"]["hook"].update(first_frame_mid_action=False)))),
    ]

    js_boards_path = STUDIO / "tools" / "js_boards.json"
    if js_boards_path.exists():
        for entry in json.loads(js_boards_path.read_text(encoding="utf-8")):
            check_cases.append(check_case(entry["name"], entry["board"]))

    _seg1_n, _ = build_narrative(
        "a boy rides a bicycle carrying a girl along the sea", "healing",
        "a boy rides a bicycle carrying a girl along the sea", "",
        ["Hook", "Turn", "Payoff"], [0.0, 5.0, 10.0], [5.0, 5.0, 5.0],
        15.0, segment="seg1")
    _full_n, _ = build_narrative(
        "a swordsman duels at dawn", "epic", "a swordsman duels at dawn",
        "", ["Hook", "Turn", "Payoff"], [0.0, 5.0, 10.0],
        [5.0, 5.0, 5.0], 15.0)

    build_cases = [
        build_case("healing_kisho_3shots",
                   "a girl drinks coffee in morning light", "healing",
                   "a girl drinks coffee in morning light",
                   ["Hook", "Turn", "Payoff"], [0.0, 5.0, 10.0],
                   [5.0, 5.0, 5.0], 15.0),
        build_case("epic_spine_5shots",
                   "a swordsman duels on a flooded battlefield", "epic",
                   "a swordsman duels on a flooded battlefield",
                   ["Hook", "Build", "Turn", "Reaction", "Payoff"],
                   [0.0, 4.0, 8.0, 12.0, 16.0],
                   [4.0, 4.0, 4.0, 4.0, 4.0], 20.0),
        build_case("cyberpunk_story_circle_8shots",
                   "a courier crosses the neon city", "cyberpunk",
                   "a courier crosses the neon city",
                   ["Hook", "Build", "Build", "Turn", "Reaction",
                    "Build", "Payoff", "Button"],
                   [0.0, 5.6, 11.2, 16.9, 22.5, 28.1, 33.8, 39.4],
                   [5.6, 5.6, 5.7, 5.6, 5.6, 5.7, 5.6, 5.6], 45.0),
        build_case("product_single_reversal_2shots",
                   "a perfume bottle turns in window light", "product",
                   "a perfume bottle turns in window light",
                   ["Hook", "Payoff"], [0.0, 5.0], [5.0, 5.0], 10.0),
        build_case("single_shot",
                   "a perfume bottle turns in window light", "product",
                   "a perfume bottle turns in window light",
                   ["Hook"], [0.0], [8.0], 8.0),
        build_case("comedy_positive_start",
                   "a waiter carries twelve plates across a busy cafe",
                   "comedy", "a waiter carries twelve plates",
                   ["Hook", "Build", "Turn", "Payoff"],
                   [0.0, 4.0, 8.0, 12.0], [4.0, 4.0, 4.0, 4.0], 16.0),
        build_case("seg1_gap_open",
                   "a boy rides a bicycle carrying a girl along the sea",
                   "healing",
                   "a boy rides a bicycle carrying a girl along the sea",
                   ["Hook", "Turn", "Payoff"], [0.0, 5.0, 10.0],
                   [5.0, 5.0, 5.0], 15.0, segment="seg1"),
        build_case("seg2_inherited_seg1",
                   "they stop at a small seaside cafe", "healing",
                   "they stop at a small seaside cafe",
                   ["Hook", "Turn", "Payoff"], [0.0, 5.0, 10.0],
                   [5.0, 5.0, 5.0], 15.0, segment="seg2",
                   inherited=_seg1_n, prev_seconds=15.0),
        build_case("seg2_after_completed_turn",
                   "the light warms as they linger", "epic",
                   "the light warms as they linger",
                   ["Hook", "Turn", "Payoff"], [0.0, 3.3, 6.7],
                   [3.3, 3.4, 3.3], 10.0, segment="seg2",
                   inherited=_full_n, prev_seconds=15.0),
        build_case("cjk_subject_kisho",
                   "小男孩骑着自行车带着小女孩沿着海边骑行", "healing",
                   "小男孩骑着自行车带着小女孩沿着海边骑行",
                   ["Hook", "Turn", "Payoff"], [0.0, 5.0, 10.0],
                   [5.0, 5.0, 5.0], 15.0),
        build_case("verb_stop_subject",
                   "a boy rides a bicycle along the sea", "travel",
                   "a boy rides a bicycle along the sea",
                   ["Hook", "Turn", "Payoff"], [0.0, 5.0, 10.0],
                   [5.0, 5.0, 5.0], 15.0),
        build_case("long_subject_trimmed",
                   "the old lighthouse keeper watches the storm roll in",
                   "documentary",
                   "the old lighthouse keeper watches the storm roll in",
                   ["Hook", "Build", "Turn", "Payoff"],
                   [0.0, 5.0, 10.0, 15.0], [5.0, 5.0, 5.0, 5.0], 20.0),
        build_case("horror_spine",
                   "a girl hears breathing behind the bedroom door",
                   "horror", "a girl hears breathing behind the door",
                   ["Hook", "Build", "Turn", "Payoff"],
                   [0.0, 4.0, 8.0, 12.0], [4.0, 4.0, 4.0, 4.0], 16.0),
        build_case("dance_kisho",
                   "a dancer in a white dress spins under stage light",
                   "dance", "a dancer in a white dress spins",
                   ["Hook", "Turn", "Payoff"], [0.0, 5.0, 10.0],
                   [5.0, 5.0, 5.0], 15.0),
    ]

    shape_cases = []
    for genre in ["healing", "epic", "horror", "dance", "product",
                  "cyberpunk", "general"]:
        for idea in ["a quiet morning by the sea", "a duel at dawn",
                     "海边骑行", "a neon chase"]:
            for total, shots in [(8, 1), (10, 2), (12, 3), (15, 3),
                                 (20, 5), (40, 7), (45, 8), (60, 6)]:
                shape_cases.append({
                    "idea": idea, "genre": genre,
                    "total_seconds": total, "shots": shots,
                    "expected": choose_shape(idea, genre, total, shots)})

    prompt_cases = [
        {"name": "turn_flip_reward",
         "shot": {"beat_role": "turn", "causal_link": "but",
                  "value_name": "closeness", "value_before": "-",
                  "value_after": "+", "micro_reward": "the reversal lands"}},
        {"name": "attempt_therefore",
         "shot": {"beat_role": "attempt", "causal_link": "therefore",
                  "value_name": "courage", "value_before": "-",
                  "value_after": "-", "micro_reward": ""}},
        {"name": "obstacle_but",
         "shot": {"beat_role": "obstacle", "causal_link": "but",
                  "value_name": "safety", "value_before": "+",
                  "value_after": "+", "micro_reward": "the problem sharpens"}},
        {"name": "and_then_no_reward",
         "shot": {"beat_role": "setup", "causal_link": "and_then",
                  "value_name": "change", "value_before": "0",
                  "value_after": "0", "micro_reward": ""}},
        {"name": "no_beat_role", "shot": {"causal_link": "therefore"}},
        {"name": "unknown_causal",
         "shot": {"beat_role": "hook", "causal_link": "meanwhile",
                  "value_name": "wonder", "value_before": "-",
                  "value_after": "-", "micro_reward": "the striking first image lands"}},
    ]
    for c in prompt_cases:
        c["expected"] = narrative_prompt_line(c["shot"])

    similarity_cases = [
        ["a girl alone with her coffee", "a girl and a man sharing coffee"],
        ["the same scene re-read", "the same scene re-read"],
        ["alpha beta gamma", "delta epsilon zeta"],
        ["the and with from", "that this into one"],
        ["小男孩骑着自行车", "小男孩骑着自行车沿海边"],
        ["", "anything at all"],
        ["courage holds the ground", "courage holds the ground firmly"],
    ]
    similarity_cases = [
        {"a": a, "b": b, "expected": text_similarity(a, b)}
        for a, b in similarity_cases]

    unit_cases = [
        "a girl wants one shared moment",
        "小男孩骑着自行车带着小女孩沿着海边骑行",
        "SUBJECT: an ordinary moment turns — what looked ordinary was the point",
        "",
        "one two three four five six seven eight nine ten eleven twelve "
        "thirteen fourteen fifteen sixteen seventeen eighteen nineteen "
        "twenty twentyone",
    ]
    unit_cases = [{"text": t, "expected": sentence_units(t)} for t in unit_cases]

    retell_cases = [
        {"name": "kisho", "narrative": cafe["narrative"]},
        {"name": "spine", "narrative": gen_epic["narrative"]},
        {"name": "empty", "narrative": {}},
    ]
    for c in retell_cases:
        c["expected"] = retell_sentence(c["narrative"])

    fixture = {
        "generated_by": "tools/make_narrative_fixture.py",
        "promptforge_version": "1.7.0",
        "check_cases": check_cases,
        "build_cases": build_cases,
        "shape_cases": shape_cases,
        "prompt_cases": prompt_cases,
        "similarity_cases": similarity_cases,
        "unit_cases": unit_cases,
        "retell_cases": retell_cases,
    }
    out = STUDIO / "tools" / "narrative_fixture.json"
    out.write_text(json.dumps(fixture, ensure_ascii=False, indent=1) + "\n",
                   encoding="utf-8")
    print(f"narrative_fixture.json: {len(check_cases)} check cases, "
          f"{len(build_cases)} build cases, {len(shape_cases)} shape cases")
    for c in check_cases:
        e = c["expected"]
        print(f"  {c['name']}: {e['verdict']} score={e['score']} "
              f"findings={len(e['findings'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
