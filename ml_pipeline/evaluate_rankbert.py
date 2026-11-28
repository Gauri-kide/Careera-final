"""RankBERT evaluation (result / score file).

    python ml_pipeline/evaluate_rankbert.py

Evaluates the fine-tuned RankBERT checkpoint on the 20 % held-out TEST registrations, which were
never used for training or epoch selection.

Protocol (per student that has held-out registrations)
  * history   = the student's TRAIN registrations (goes into the "Attended" part of the query)
  * candidates= every event the student did NOT register for in TRAIN
  * relevant  = the student's held-out TEST registrations
  * RankBERT scores every (student, candidate) pair, candidates are sorted by score

Metrics: Precision@K, Recall@K, NDCG@K, MAP@K, HitRate@K, Coverage@K (K = 5, 10), MRR, mean
per-student ROC-AUC, score separation (mean probability on held-out positives vs the others),
and serving latency. Output: models/metrics.json (read by the API and by the website).
"""
import datetime as dt
import json
import random
import time

import config as cfg
import numpy as np
import pandas as pd
import rankbert as rb


def main():
    scorer = rb.RankBERT.load()
    users = rb.users_from_df(pd.read_csv(cfg.PROCESSED_DIR / "users.csv", dtype={"id": str}))
    events = rb.events_from_df(pd.read_csv(cfg.PROCESSED_DIR / "events.csv", dtype={"id": str}))
    train = pd.read_csv(cfg.FEATURES_DIR / "train_regs.csv", dtype={"user_id": str, "event_id": str})
    test = pd.read_csv(cfg.FEATURES_DIR / "test_regs.csv", dtype={"user_id": str, "event_id": str})

    metrics = rb.evaluate_ranking(scorer, users, events, train, test, cfg.EVAL_KS)

    # ---- random-ranking reference (same protocol, shuffled candidates) so the numbers can be read ----
    hist, held = rb.history_by_user(train), rb.history_by_user(test)
    rng = random.Random(cfg.RANDOM_SEED)
    ids = [e["eventId"] for e in events]
    rnd_ranked, rel = {}, {}
    for u, h in held.items():
        cand = [e for e in ids if e not in hist.get(u, [])]
        rng.shuffle(cand)
        rnd_ranked[u] = cand
        rel[u] = {e for e in h if e not in hist.get(u, [])}
    random_ref = rb.ranking_metrics(rnd_ranked, rel, len(ids), cfg.EVAL_KS)

    # ---- score separation: probability on held-out positives vs other unseen events ----
    ev_by_id = {e["eventId"]: e for e in events}
    user_by_id = {u["uid"]: u for u in users}
    pos_p, neg_p = [], []
    for u in list(held)[:60]:
        if u not in user_by_id:
            continue
        cand = [ev_by_id[e] for e in ids if e not in hist.get(u, [])]
        att = rb.history_labels(hist.get(u, []), ev_by_id)
        p = rb.sigmoid(scorer.score_events(user_by_id[u], cand, att))
        for e, s in zip(cand, p):
            (pos_p if e["eventId"] in rel.get(u, set()) else neg_p).append(float(s))

    # ---- serving latency (cold cache) ----
    lat = []
    for u in list(user_by_id)[:15]:
        scorer._cache.clear()
        t0 = time.perf_counter()
        rb.recommend(scorer, {**user_by_id[u], "registeredEventIds": hist.get(u, [])}, events, top_n=10)
        lat.append((time.perf_counter() - t0) * 1000)

    meta = scorer.meta
    result = {
        "algorithm": "RankBERT",
        "model": {
            "base_model": meta.get("base_model"), "base_type": meta.get("base_type"),
            "pretrained": meta.get("pretrained"), "n_params": meta.get("n_params"),
            "best_epoch": meta.get("best_epoch"), "trained_at": meta.get("trained_at"),
        },
        "dataset": cfg.DATASET,
        "protocol": "per-student ranking of all events not registered in TRAIN; relevant = held-out TEST registrations",
        "split": {"train_registrations": int(len(train)), "test_registrations": int(len(test)),
                  "n_events": len(events), "n_eval_users": metrics["n_eval_users"]},
        "metrics": {k: round(v, 4) if isinstance(v, float) else v for k, v in metrics.items()},
        "random_ranking_reference": {k: round(v, 4) if isinstance(v, float) else v for k, v in random_ref.items()
                                     if k in ("ndcg@5", "ndcg@10", "hit_rate@10", "mrr", "precision@10")},
        "score_separation": {
            "mean_probability_relevant": round(float(np.mean(pos_p)), 4) if pos_p else None,
            "mean_probability_other": round(float(np.mean(neg_p)), 4) if neg_p else None,
        },
        "latency_ms_per_request": {"mean": round(float(np.mean(lat)), 1), "p95": round(float(np.percentile(lat, 95)), 1),
                                   "candidates_per_request": len(events)},
        "training_history": meta.get("training_history", []),
        "evaluated_at": dt.datetime.now().isoformat(timespec="seconds"),
        "note": ("Synthetic registrations are generated from interest/tag overlap, so absolute numbers are "
                 "optimistic; judge the lift over the random reference and re-evaluate on real app data."
                 if cfg.DATASET == "synthetic" else "Evaluated on exported real app data."),
    }
    cfg.EVAL_RESULTS_PATH.write_text(json.dumps(result, indent=2))

    m, r = result["metrics"], result["random_ranking_reference"]
    print("=" * 70)
    print(f"RankBERT evaluation | base={meta.get('base_model')} ({meta.get('base_type')}) | "
          f"{m['n_eval_users']} test students")
    print("=" * 70)
    print(f"{'metric':<16}{'RankBERT':>10}{'random':>10}")
    for k in ("precision@5", "recall@5", "ndcg@5", "map@5", "hit_rate@5",
              "precision@10", "recall@10", "ndcg@10", "map@10", "hit_rate@10", "mrr"):
        print(f"{k:<16}{m[k]:>10.4f}{(r.get(k) if r.get(k) is not None else float('nan')):>10.4f}")
    print(f"{'coverage@10':<16}{m['coverage@10']:>10.4f}")
    print(f"{'AUC (per user)':<16}{m['auc']:>10.4f}")
    print(f"Probability on relevant events: {result['score_separation']['mean_probability_relevant']} "
          f"vs others: {result['score_separation']['mean_probability_other']}")
    print(f"Latency / request: mean {result['latency_ms_per_request']['mean']} ms, p95 {result['latency_ms_per_request']['p95']} ms")
    print(f"\nSaved -> {cfg.EVAL_RESULTS_PATH}")


if __name__ == "__main__":
    main()
