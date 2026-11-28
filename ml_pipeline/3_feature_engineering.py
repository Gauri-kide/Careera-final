"""Step 3 - Train/test split + RankBERT text features.

Outputs (data/features/):
  train_regs.csv / test_regs.csv   80 % / 20 % split of registrations (seed 42, zero overlap)
  event_features.csv               category, tags and TRAIN registration count per event (for inspection)
  user_features.csv                profile + TRAIN-only history
  rankbert_text_preview.csv        a sample of the exact (query, event text, label) strings BERT reads

The test registrations are never read by training; they are only used by evaluate_rankbert.py.
"""
import random

import config as cfg
import pandas as pd
import rankbert as rb
from sklearn.model_selection import train_test_split

cfg.FEATURES_DIR.mkdir(parents=True, exist_ok=True)

users = pd.read_csv(cfg.PROCESSED_DIR / "users.csv", dtype={"id": str})
events = pd.read_csv(cfg.PROCESSED_DIR / "events.csv", dtype={"id": str})
regs = pd.read_csv(cfg.PROCESSED_DIR / "registrations.csv", dtype={"user_id": str, "event_id": str})

# ---- 80 / 20 split ---------------------------------------------------------
train_regs, test_regs = train_test_split(regs, test_size=cfg.TEST_SIZE, random_state=cfg.RANDOM_SEED)
train_regs, test_regs = train_regs.copy(), test_regs.copy()
assert not set(zip(train_regs.user_id, train_regs.event_id)) & set(zip(test_regs.user_id, test_regs.event_id)), \
    "train/test overlap detected"

# ---- inspection features (TRAIN only) --------------------------------------
ev_feat = events[["id", "category", "tags"]].copy()
counts = train_regs.groupby("event_id").size()
ev_feat["train_registrations"] = ev_feat["id"].map(counts).fillna(0).astype(int)

hist = rb.history_by_user(train_regs)
us_feat = users.copy()
us_feat["n_train_regs"] = us_feat["id"].map(lambda u: len(hist.get(u, [])))
us_feat["train_event_ids"] = us_feat["id"].map(lambda u: "|".join(hist.get(u, [])))

# ---- preview of the BERT input strings -------------------------------------
ev_dicts = rb.events_from_df(events)
us_dicts = rb.users_from_df(users)
pairs = rb.build_train_pairs(us_dicts, ev_dicts, hist, random.Random(cfg.RANDOM_SEED))
preview = pd.DataFrame(pairs[:200], columns=["query", "event_text", "label"])

train_regs.to_csv(cfg.FEATURES_DIR / "train_regs.csv", index=False)
test_regs.to_csv(cfg.FEATURES_DIR / "test_regs.csv", index=False)
ev_feat.to_csv(cfg.FEATURES_DIR / "event_features.csv", index=False)
us_feat.to_csv(cfg.FEATURES_DIR / "user_features.csv", index=False)
preview.to_csv(cfg.FEATURES_DIR / "rankbert_text_preview.csv", index=False)

total = len(train_regs) + len(test_regs)
print("Feature engineering + train/test split done")
print(f"Train: {len(train_regs)} ({len(train_regs)/total:.0%}) | Test: {len(test_regs)} ({len(test_regs)/total:.0%})")
print(f"Users with no train history (cold start): {(us_feat['n_train_regs'] == 0).sum()}")
print(f"Example BERT input ->\n  query: {pairs[0][0]}\n  event: {pairs[0][1][:140]}...\n  label: {pairs[0][2]}")
