"""Step 2 - Data preprocessing.

Reads data/<dataset>_{users,events,registrations}.csv (created by generate_synthetic_data.py),
cleans them, enforces referential integrity and writes data/processed/*.csv.
"""
import config as cfg
import pandas as pd

cfg.PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

for path in (cfg.RAW_USERS, cfg.RAW_EVENTS, cfg.RAW_REGS):
    if not path.exists():
        raise SystemExit(f"Missing {path}. Run `python generate_synthetic_data.py` first.")

users = pd.read_csv(cfg.RAW_USERS)
events = pd.read_csv(cfg.RAW_EVENTS)
regs = pd.read_csv(cfg.RAW_REGS)
n_before = (len(users), len(events), len(regs))

# Required columns present and not empty
users = users.dropna(subset=["id", "interests"])
events = events.dropna(subset=["id", "tags"])
regs = regs.dropna(subset=["user_id", "event_id"])

# IDs are treated as strings everywhere (synthetic = ints, real app = "evt_..." / uid strings)
for df, cols in ((users, ["id"]), (events, ["id"]), (regs, ["user_id", "event_id"])):
    for c in cols:
        df[c] = df[c].astype(str).str.strip()

# Normalise free-text list columns (lower-case, trimmed, no empty items)
def _norm_list(series):
    return series.fillna("").map(
        lambda s: ",".join(p.strip().lower() for p in str(s).split(",") if p.strip())
    )

users["interests"] = _norm_list(users["interests"])
events["tags"] = _norm_list(events["tags"])
if "skills" in users.columns:
    users["skills"] = _norm_list(users["skills"])

# Remove duplicates
users = users.drop_duplicates(subset=["id"])
events = events.drop_duplicates(subset=["id"])
regs = regs.drop_duplicates(subset=["user_id", "event_id"])

# Referential integrity: every registration must point at an existing user AND event
valid = regs["user_id"].isin(users["id"]) & regs["event_id"].isin(events["id"])
dropped = int((~valid).sum())
regs = regs[valid]

users.to_csv(cfg.PROCESSED_DIR / "users.csv", index=False)
events.to_csv(cfg.PROCESSED_DIR / "events.csv", index=False)
regs.to_csv(cfg.PROCESSED_DIR / "registrations.csv", index=False)

density = len(regs) / (len(users) * len(events))
print("Preprocessing done")
print(f"Users: {len(users)} | Events: {len(events)} | Registrations: {len(regs)}")
print(f"Rows removed (nulls/duplicates/orphans): users={n_before[0]-len(users)}, "
      f"events={n_before[1]-len(events)}, regs={n_before[2]-len(regs)} (orphans={dropped})")
print(f"Interaction matrix density: {density:.1%}")
