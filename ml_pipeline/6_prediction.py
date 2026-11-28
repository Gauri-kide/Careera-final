"""Step 6 - Prediction demo with RankBERT.

    python ml_pipeline/6_prediction.py                  # known student + brand-new student
    python ml_pipeline/6_prediction.py --user 12 --top 5
"""
import argparse

import config as cfg
import pandas as pd
import rankbert as rb


def load_data():
    users = rb.users_from_df(pd.read_csv(cfg.PROCESSED_DIR / "users.csv", dtype={"id": str}))
    events = rb.events_from_df(pd.read_csv(cfg.PROCESSED_DIR / "events.csv", dtype={"id": str}))
    train = pd.read_csv(cfg.FEATURES_DIR / "train_regs.csv", dtype={"user_id": str, "event_id": str})
    return {u["uid"]: u for u in users}, events, rb.history_by_user(train)


def show(result, title):
    print(f"\n{title}  [algorithm={result['algorithm']} | model={result['rankingModel']} | "
          f"history={result['historySize']} | {result['latencyMs']} ms]")
    for i, it in enumerate(result["recommendations"], 1):
        ev, sc = it["event"], it["score"]
        print(f"  {i}. [{ev['eventId']}] {ev['title']}  (RankBERT {sc['finalScore']*100:.0f}% | logit {sc['rankBertScore']:+.2f})")
        print(f"       why: {it['primaryReason']}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--user", help="student id from data/processed/users.csv")
    ap.add_argument("--top", type=int, default=5)
    args = ap.parse_args()

    scorer = rb.RankBERT.load()
    users, events, hist = load_data()
    if args.user:
        u = users[str(args.user)]
        show(rb.recommend(scorer, {**u, "registeredEventIds": hist.get(u["uid"], [])}, events, args.top),
             f"Student {u['uid']} ({u['branch']}, interests: {', '.join(u['interests'])})")
        return
    uid = next(iter(users))
    u = users[uid]
    show(rb.recommend(scorer, {**u, "registeredEventIds": hist.get(uid, [])}, events, args.top),
         f"Student {uid} ({u['branch']}, interests: {', '.join(u['interests'])})")
    new = {"uid": "new-student", "branch": "CSE", "year": 3, "cgpa": 8.2,
           "interests": ["web development", "javascript"], "skills": ["react", "javascript"], "pastEvents": []}
    show(rb.recommend(scorer, new, events, args.top), "Brand-new student (no history)")


if __name__ == "__main__":
    main()
