"""Tests for the RankBERT pipeline.  Run: python -m pytest ml_pipeline/tests -q

Pure-logic tests always run. Tests that need the trained checkpoint are skipped until
`python ml_pipeline/run_all.py` has been executed.
"""
import json
import random
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import config as cfg  # noqa: E402
import rankbert as rb  # noqa: E402

needs_model = pytest.mark.skipif(not (cfg.RANKBERT_DIR / "config.json").exists(),
                                 reason="RankBERT checkpoint not trained yet")


def _events():
    return rb.events_from_df(pd.read_csv(cfg.DATA_DIR / "synthetic_events.csv", dtype={"id": str}))


def _users():
    return rb.users_from_df(pd.read_csv(cfg.DATA_DIR / "synthetic_users.csv", dtype={"id": str}))


def test_metrics_perfect_and_worst():
    ranked = {"u": ["a", "b", "c", "d"]}
    perfect = rb.ranking_metrics(ranked, {"u": {"a", "b"}}, 4, (2,))
    assert perfect["ndcg@2"] == pytest.approx(1.0) and perfect["precision@2"] == 1.0 and perfect["mrr"] == 1.0
    worst = rb.ranking_metrics(ranked, {"u": {"d"}}, 4, (2,))
    assert worst["ndcg@2"] == 0.0 and worst["hit_rate@2"] == 0.0 and worst["mrr"] == 0.25


def test_split_has_no_overlap():
    tr, te = cfg.FEATURES_DIR / "train_regs.csv", cfg.FEATURES_DIR / "test_regs.csv"
    if not (tr.exists() and te.exists()):
        pytest.skip("run 3_feature_engineering.py first")
    a, b = pd.read_csv(tr), pd.read_csv(te)
    assert not set(zip(a.user_id, a.event_id)) & set(zip(b.user_id, b.event_id))


def test_train_pairs_use_train_rows_only_and_no_target_leak():
    events, users = _events(), _users()
    ev_by_id = {e["eventId"]: e for e in events}
    hist = {users[0]["uid"]: [events[0]["eventId"], events[1]["eventId"], events[2]["eventId"]]}
    pairs = rb.build_train_pairs(users[:1], events, hist, random.Random(0), neg_ratio=2)
    assert sum(p[2] for p in pairs) == 3 and len(pairs) == 3 + 6
    pos_texts = {rb.event_text(ev_by_id[e]) for e in hist[users[0]["uid"]]}
    assert {p[1] for p in pairs if p[2] == 1} == pos_texts
    assert not ({p[1] for p in pairs if p[2] == 0} & pos_texts)


def test_eligibility_filter():
    ev = {"eligibilityBranches": ["CSE"], "eligibilityYears": [3], "cgpaMin": 8.0}
    assert rb.check_eligibility({"branch": "CSE", "year": 3, "cgpa": 8.5}, ev)[0]
    assert not rb.check_eligibility({"branch": "Mechanical", "year": 3, "cgpa": 9}, ev)[0]
    assert not rb.check_eligibility({"branch": "CSE", "year": 2, "cgpa": 9}, ev)[0]
    assert not rb.check_eligibility({"branch": "CSE", "year": 3, "cgpa": 7}, ev)[0]


@needs_model
def test_recommend_shape_and_order():
    scorer = rb.RankBERT.load()
    events, user = _events(), _users()[0]
    seen = [events[0]["eventId"]]
    res = rb.recommend(scorer, {**user, "registeredEventIds": seen}, events, top_n=5)
    assert res["algorithm"] == "rankbert" and 0 < len(res["recommendations"]) <= 5
    logits = [r["score"]["rankBertScore"] for r in res["recommendations"]]
    assert logits == sorted(logits, reverse=True)
    ids = [r["event"]["eventId"] for r in res["recommendations"]]
    assert len(set(ids)) == len(ids) and seen[0] not in ids
    assert all(0 <= r["score"]["finalScore"] <= 1 and r["isEligible"] for r in res["recommendations"])


@needs_model
def test_metrics_file_beats_random():
    if not cfg.EVAL_RESULTS_PATH.exists():
        pytest.skip("run evaluate_rankbert.py first")
    r = json.loads(cfg.EVAL_RESULTS_PATH.read_text())
    assert r["algorithm"] == "RankBERT"
    assert r["metrics"]["ndcg@10"] >= r["random_ranking_reference"]["ndcg@10"]
