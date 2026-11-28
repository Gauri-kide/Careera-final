"""Export REAL app data (.careerra-db.json) into the pipeline's CSV format.

    python ml_pipeline/export_app_data.py
    CAREERRA_DATASET=app python ml_pipeline/run_all.py --skip-data

Writes data/app_users.csv, data/app_events.csv, data/app_registrations.csv.
IDs stay as the app's string ids (uid / evt_...). Needs a reasonable number of registrations
(rule of thumb: >= 20 events and >= 200 registrations) before fine-tuning RankBERT on it is meaningful.
"""
import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
db = json.loads((ROOT / ".careerra-db.json").read_text())

users = []
for u in db.get("users", []):
    p = u.get("profile", u)
    if p.get("role", "student") != "student":
        continue
    users.append({
        "id": p["uid"], "email": p.get("email", ""), "name": p.get("displayName", ""),
        "college": p.get("college", ""), "branch": p.get("branch", ""), "year": p.get("year", 1),
        "cgpa": p.get("cgpa", 10), "interests": ",".join(p.get("interests", [])),
        "skills": ",".join(p.get("skills", [])), "created_at": "",
    })

events = [{
    "id": e["eventId"], "title": e.get("title", ""), "description": e.get("description", ""),
    "category": e.get("category", ""), "tags": ",".join(e.get("tags", [])),
    "capacity": "", "fee": e.get("registrationFee", 0), "mode": "", "location": e.get("venue", ""),
    "start_date": e.get("date", ""), "organizer_id": e.get("organizerId", ""),
    "eligibility_branches": ",".join(e.get("eligibilityBranches", [])),
    "eligibility_years": ",".join(str(y) for y in e.get("eligibilityYears", [])),
    "cgpa_min": e.get("cgpaMin", 0),
} for e in db.get("events", []) if e.get("moderationStatus", "approved") == "approved"]

regs = [{
    "id": i + 1, "user_id": r["userId"], "event_id": r["eventId"],
    "registered_at": r.get("registeredAt", ""), "attended": r.get("status") == "attended",
} for i, r in enumerate(db.get("registrations", [])) if r.get("status") != "cancelled"]

out = ROOT / "data"
out.mkdir(exist_ok=True)
pd.DataFrame(users).to_csv(out / "app_users.csv", index=False)
pd.DataFrame(events).to_csv(out / "app_events.csv", index=False)
pd.DataFrame(regs).to_csv(out / "app_registrations.csv", index=False)
print(f"Exported {len(users)} students, {len(events)} events, {len(regs)} registrations -> {out}/app_*.csv")
if len(events) < 20 or len(regs) < 200:
    print("NOTE: not enough real data yet to fine-tune RankBERT reliably - keep training on the synthetic "
          "dataset; the API still ranks real app events with that model.")
