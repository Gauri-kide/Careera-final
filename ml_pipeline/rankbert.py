"""RankBERT - the single ranking algorithm of the Careerra recommender.

RankBERT is a BERT *cross-encoder* ranker (monoBERT style):

    [CLS] student query [SEP] event text [SEP]  ->  BERT  ->  one relevance logit

The student query (branch, year, interests, skills, categories of events attended) and the
event text (title, category, tags, description) are encoded **jointly**, so self-attention
can compare every student word with every event word. The logit is turned into a probability
with a sigmoid and events are sorted by it.

Every pipeline step (3 features, 4 training, 5 evaluation, 6 prediction, 7 API) imports this
module, so training, evaluation and serving use exactly one implementation.

Eligibility (branch / year / CGPA) is a hard *filter*, not a scoring algorithm: it only
removes events the student is not allowed to join. Matched interests / skills shown in the UI
are plain text-overlap *explanations*; they never influence the ranking.
"""
from __future__ import annotations

import hashlib
import json
import math
import random
import re
import time
from collections import OrderedDict
from typing import Any, Iterable

import numpy as np
import pandas as pd

import config as cfg

# =============================================================================
# 1. Data adapters (same field names as the TypeScript types in src/types.ts)
# =============================================================================


def _split_csv(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, (list, tuple, set)):
        return [str(v).strip() for v in value if str(v).strip()]
    if isinstance(value, float) and math.isnan(value):
        return []
    return [p.strip() for p in str(value).split(",") if p.strip()]


def _num(value: Any, default: float) -> float:
    try:
        if value is None or (isinstance(value, float) and math.isnan(value)) or value == "":
            return default
        return float(value)
    except (TypeError, ValueError):
        return default


def events_from_df(df: pd.DataFrame) -> list[dict]:
    """CSV events -> CollegeEvent-shaped dicts. Missing eligibility = open to all."""
    events = []
    for r in df.to_dict("records"):
        years = [int(float(y)) for y in _split_csv(r.get("eligibility_years")) if str(y).replace(".", "").isdigit()]
        desc = r.get("description", "")
        events.append({
            "eventId": str(r["id"]),
            "title": str(r.get("title", "")),
            "description": "" if desc is None or (isinstance(desc, float) and math.isnan(desc)) else str(desc),
            "category": str(r.get("category", "")),
            "tags": _split_csv(r.get("tags")),
            "eligibilityBranches": _split_csv(r.get("eligibility_branches")) or ["All Branches"],
            "eligibilityYears": years,
            "cgpaMin": _num(r.get("cgpa_min"), 0.0),
            "moderationStatus": "approved",
            "date": str(r.get("start_date", "")),
            "venue": str(r.get("location", "")),
            "registrationFee": _num(r.get("fee"), 0.0),
        })
    return events


def users_from_df(df: pd.DataFrame) -> list[dict]:
    """CSV users -> UserProfile-shaped dicts (missing skills -> [], missing cgpa -> 10.0)."""
    users = []
    for r in df.to_dict("records"):
        users.append({
            "uid": str(r["id"]),
            "displayName": str(r.get("name", r["id"])),
            "branch": str(r.get("branch", "")),
            "year": int(_num(r.get("year"), 1)),
            "cgpa": _num(r.get("cgpa"), 10.0),
            "interests": _split_csv(r.get("interests")),
            "skills": _split_csv(r.get("skills")),
            "pastEvents": [],
        })
    return users


def history_by_user(regs: pd.DataFrame) -> dict[str, list[str]]:
    """user id -> ordered, de-duplicated list of registered event ids (file order)."""
    out: dict[str, list[str]] = {}
    for u, e in zip(regs["user_id"].astype(str), regs["event_id"].astype(str)):
        bucket = out.setdefault(u, [])
        if e not in bucket:
            bucket.append(e)
    return out


# =============================================================================
# 2. Text construction (what BERT actually reads)
# =============================================================================
def _strings(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, (list, tuple, set)):
        return [str(x).strip() for x in value if str(x).strip()]
    return [str(value).strip()] if str(value).strip() else []


def history_labels(event_ids: Iterable[str], event_by_id: dict[str, dict], limit: int = 5) -> list[str]:
    """Categories of the events a student already attended (unique, in order)."""
    seen: list[str] = []
    for eid in event_ids:
        ev = event_by_id.get(str(eid))
        cat = (ev or {}).get("category", "")
        if cat and cat not in seen:
            seen.append(cat)
    return seen[:limit]


def student_query(student: dict, attended: list[str] | None = None) -> str:
    parts = []
    if student.get("branch"):
        parts.append(f"Branch: {student['branch']}")
    if student.get("year"):
        parts.append(f"Year: {student['year']}")
    interests = _strings(student.get("interests"))
    if interests:
        parts.append("Interests: " + ", ".join(interests))
    skills = _strings(student.get("skills"))
    if skills:
        parts.append("Skills: " + ", ".join(skills))
    if attended:
        parts.append("Attended: " + ", ".join(attended))
    return ". ".join(parts) + "."


def event_text(event: dict) -> str:
    parts = [str(event.get("title", "")).strip()]
    if event.get("category"):
        parts.append(f"Category: {event['category']}")
    tags = _strings(event.get("tags"))
    if tags:
        parts.append("Tags: " + ", ".join(tags))
    if event.get("description"):
        parts.append(str(event["description"]).strip())
    return ". ".join(p for p in parts if p)[: cfg.RANKBERT_EVENT_CHARS]


# =============================================================================
# 3. Eligibility filter (hard rule, not a ranking signal)
# =============================================================================
def check_eligibility(student: dict, event: dict) -> tuple[bool, str | None]:
    branch_l = str(student.get("branch", "")).lower().strip()
    branches = event.get("eligibilityBranches") or ["All Branches"]

    def _branch_ok(b: str) -> bool:
        bl = str(b).lower().strip()
        return bl in ("", "all branches") or bl == branch_l or bl in branch_l or (branch_l and branch_l in bl)

    years = event.get("eligibilityYears") or []
    year_ok = (not years) or student.get("year") in years
    cgpa_ok = _num(student.get("cgpa"), 10.0) >= _num(event.get("cgpaMin"), 0.0)
    if not any(_branch_ok(b) for b in branches):
        return False, f"Restricted to {', '.join(branches)}"
    if not year_ok:
        return False, f"Open to Year {', '.join(str(y) for y in years)} students"
    if not cgpa_ok:
        return False, f"Requires minimum CGPA of {_num(event.get('cgpaMin'), 0.0):.1f}"
    return True, None


# =============================================================================
# 4. Explanations (display only - never used for ranking)
# =============================================================================
_WORD = re.compile(r"[a-z0-9+#.]+")
_STOP = {"a", "an", "and", "the", "of", "to", "in", "for", "on", "with", "at", "by", "from", "is", "are", "or"}


def _tokens(text: str) -> set[str]:
    return {t.strip(".") for t in _WORD.findall((text or "").lower()) if len(t.strip(".")) >= 2 and t not in _STOP}


def _overlaps(term: str, blob: str, blob_tokens: set[str]) -> bool:
    t = term.lower().strip()
    if not t:
        return False
    if t in blob:
        return True
    toks = _tokens(t)
    return bool(toks) and len(toks & blob_tokens) >= max(1, math.ceil(len(toks) / 2))


def explain(student: dict, event: dict) -> dict:
    blob = " ".join([str(event.get("title", "")), str(event.get("category", "")),
                     " ".join(_strings(event.get("tags"))), str(event.get("description", ""))]).lower()
    blob_tokens = _tokens(blob)
    interests = [i for i in _strings(student.get("interests")) if _overlaps(i, blob, blob_tokens)]
    skills = [s for s in _strings(student.get("skills")) if _overlaps(s, blob, blob_tokens)]
    keywords = _strings(event.get("tags"))[:6]
    if len(keywords) < 4:
        for tok in sorted(_tokens(event.get("title", "")), key=len, reverse=True):
            if tok not in keywords and len(tok) >= 4:
                keywords.append(tok)
            if len(keywords) >= 6:
                break
    return {"matchedInterests": interests, "matchedSkills": skills, "keywords": keywords}


# =============================================================================
# 5. Ranking metrics
# =============================================================================
def ranking_metrics(ranked: dict[str, list[str]], relevant: dict[str, set[str]], n_items: int,
                    ks: Iterable[int] = cfg.EVAL_KS) -> dict:
    """Precision / Recall / NDCG / MAP / HitRate @K, MRR and coverage.

    ranked:   user -> candidate event ids sorted best-first
    relevant: user -> set of held-out (relevant) event ids
    """
    res: dict[str, float] = {}
    users = [u for u in relevant if relevant[u] and u in ranked]
    mrr = []
    for u in users:
        pos = [i for i, e in enumerate(ranked[u]) if e in relevant[u]]
        mrr.append(1.0 / (pos[0] + 1) if pos else 0.0)
    for k in ks:
        prec, rec, ndcg, ap, hit = [], [], [], [], []
        recommended: set[str] = set()
        for u in users:
            top = ranked[u][:k]
            rel = relevant[u]
            n_rel = len(rel)
            recommended.update(top)
            hits = [1.0 if e in rel else 0.0 for e in top]
            nh = sum(hits)
            prec.append(nh / k)
            rec.append(nh / n_rel)
            hit.append(1.0 if nh > 0 else 0.0)
            dcg = sum(h / math.log2(r + 2) for r, h in enumerate(hits))
            idcg = sum(1.0 / math.log2(r + 2) for r in range(min(n_rel, k)))
            ndcg.append(dcg / idcg if idcg > 0 else 0.0)
            cum, s = 0.0, 0.0
            for r, h in enumerate(hits):
                if h:
                    cum += 1
                    s += cum / (r + 1)
            ap.append(s / min(n_rel, k))
        res[f"precision@{k}"] = float(np.mean(prec)) if prec else 0.0
        res[f"recall@{k}"] = float(np.mean(rec)) if rec else 0.0
        res[f"ndcg@{k}"] = float(np.mean(ndcg)) if ndcg else 0.0
        res[f"map@{k}"] = float(np.mean(ap)) if ap else 0.0
        res[f"hit_rate@{k}"] = float(np.mean(hit)) if hit else 0.0
        res[f"coverage@{k}"] = len(recommended) / n_items if n_items else 0.0
    res["mrr"] = float(np.mean(mrr)) if mrr else 0.0
    res["n_eval_users"] = len(users)
    return res


# =============================================================================
# 6. Training data
# =============================================================================
def build_train_pairs(users: list[dict], events: list[dict], train_hist: dict[str, list[str]],
                      rng: random.Random, neg_ratio: int = cfg.RANKBERT_NEG_RATIO) -> list[tuple[str, str, int]]:
    """(query, event_text, label) pairs.

    positive  = event the student registered for (TRAIN rows only). The target event is removed
                from the "Attended" part of its own query (leave-one-out) so the model cannot
                simply copy the answer.
    negative  = `neg_ratio` random events per positive that the student did NOT register for in
                the training data. Test rows are never read here.
    """
    ev_by_id = {e["eventId"]: e for e in events}
    ev_text = {eid: event_text(e) for eid, e in ev_by_id.items()}
    all_ids = list(ev_by_id)
    pairs: list[tuple[str, str, int]] = []
    for u in users:
        eids = [e for e in train_hist.get(u["uid"], []) if e in ev_by_id]
        if not eids:
            continue
        pos = set(eids)
        for target in eids:
            others = [e for e in eids if e != target]
            pairs.append((student_query(u, history_labels(others, ev_by_id)), ev_text[target], 1))
        pool = [e for e in all_ids if e not in pos]
        for e in rng.sample(pool, min(len(pool), neg_ratio * len(eids))):
            drop = rng.choice(eids)
            hist = [x for x in eids if x != drop]
            pairs.append((student_query(u, history_labels(hist, ev_by_id)), ev_text[e], 0))
    rng.shuffle(pairs)
    return pairs


# =============================================================================
# 7. Model wrapper
# =============================================================================
def _device():
    import torch
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


class RankBERT:
    """Loads the fine-tuned checkpoint and scores (student, event) pairs."""

    def __init__(self, model, tokenizer, meta: dict, max_len: int):
        self.model = model.eval()
        self.tokenizer = tokenizer
        self.meta = meta
        self.max_len = max_len
        self.device = _device()
        self.model.to(self.device)
        self._cache: "OrderedDict[str, float]" = OrderedDict()

    # ---- loading -------------------------------------------------------------------------
    @classmethod
    def load(cls, path=None) -> "RankBERT":
        from transformers import AutoModelForSequenceClassification, AutoTokenizer
        path = path or cfg.RANKBERT_DIR
        if not (path / "config.json").exists():
            raise FileNotFoundError(
                f"RankBERT checkpoint not found in {path}. Train it first: python ml_pipeline/run_all.py "
                "(or python ml_pipeline/4_train_rankbert.py)")
        meta = json.loads(cfg.RANKBERT_META_PATH.read_text()) if cfg.RANKBERT_META_PATH.exists() else {}
        tok = AutoTokenizer.from_pretrained(str(path))
        model = AutoModelForSequenceClassification.from_pretrained(str(path))
        return cls(model, tok, meta, int(meta.get("max_len", cfg.RANKBERT_MAX_LEN)))

    # ---- inference -----------------------------------------------------------------------
    def predict_logits(self, queries: list[str], docs: list[str], batch_size: int = 64) -> np.ndarray:
        import torch
        out = np.zeros(len(queries), dtype=float)
        todo, keys = [], []
        for i, (q, d) in enumerate(zip(queries, docs)):
            key = hashlib.md5((q + "\x00" + d).encode()).hexdigest()
            if key in self._cache:
                out[i] = self._cache[key]
                self._cache.move_to_end(key)
            else:
                todo.append(i)
                keys.append(key)
        with torch.no_grad():
            for s in range(0, len(todo), batch_size):
                idx = todo[s:s + batch_size]
                enc = self.tokenizer([queries[i] for i in idx], [docs[i] for i in idx], truncation="longest_first",
                                     max_length=self.max_len, padding=True, return_tensors="pt").to(self.device)
                logits = self.model(**enc).logits.reshape(-1).float().cpu().numpy()
                for j, i in enumerate(idx):
                    out[i] = logits[j]
                    self._cache[keys[s + j]] = float(logits[j])
        while len(self._cache) > 20000:
            self._cache.popitem(last=False)
        return out

    def score_events(self, student: dict, events: list[dict], attended: list[str] | None = None) -> np.ndarray:
        q = student_query(student, attended)
        return self.predict_logits([q] * len(events), [event_text(e) for e in events])


def sigmoid(x):
    return 1.0 / (1.0 + np.exp(-np.asarray(x, dtype=float)))


# =============================================================================
# 8. Offline ranking evaluation (used for validation in step 4 and test in step 5)
# =============================================================================
def evaluate_ranking(scorer: RankBERT, users: list[dict], events: list[dict], hist_regs: pd.DataFrame,
                     heldout_regs: pd.DataFrame, ks: Iterable[int] = cfg.EVAL_KS) -> dict:
    """Rank every event the student has NOT registered for in `hist_regs`; relevant = `heldout_regs`."""
    ev_by_id = {e["eventId"]: e for e in events}
    hist = history_by_user(hist_regs)
    held = history_by_user(heldout_regs)
    user_by_id = {u["uid"]: u for u in users}
    eval_users = [u for u in held if u in user_by_id]

    queries, docs, index = [], [], []
    ev_txt = {eid: event_text(e) for eid, e in ev_by_id.items()}
    for uid in eval_users:
        h = hist.get(uid, [])
        q = student_query(user_by_id[uid], history_labels(h, ev_by_id))
        for eid in ev_by_id:
            if eid not in h:
                queries.append(q)
                docs.append(ev_txt[eid])
                index.append((uid, eid))
    logits = scorer.predict_logits(queries, docs)

    per_user: dict[str, list[tuple[float, str]]] = {}
    for (uid, eid), s in zip(index, logits):
        per_user.setdefault(uid, []).append((float(s), eid))
    ranked = {u: [e for _, e in sorted(v, key=lambda t: (-t[0], t[1]))] for u, v in per_user.items()}
    relevant = {u: {e for e in held[u] if e not in set(hist.get(u, []))} for u in eval_users}

    res = ranking_metrics(ranked, relevant, len(ev_by_id), ks)

    # ROC-AUC per user (held-out positives vs the other unseen events), averaged
    from sklearn.metrics import roc_auc_score
    aucs = []
    for u, v in per_user.items():
        y = [1 if e in relevant[u] else 0 for _, e in v]
        if 0 < sum(y) < len(y):
            aucs.append(roc_auc_score(y, [s for s, _ in v]))
    res["auc"] = float(np.mean(aucs)) if aucs else 0.0
    return res


# =============================================================================
# 9. Serving-time recommendation
# =============================================================================
def recommend(scorer: RankBERT, student: dict, events: list[dict], top_n: int = 10,
              exclude_seen: bool = True) -> dict:
    """Recommend events for one student. Returns the shape the website expects."""
    t0 = time.perf_counter()
    student = {**{"interests": [], "skills": [], "pastEvents": [], "branch": "", "year": 1, "cgpa": 10.0}, **student}
    pool = [e for e in events if e.get("moderationStatus", "approved") == "approved"]
    model_name = scorer.meta.get("base_model", "rankbert")
    base = {"algorithm": "rankbert", "mode": "rankbert_cross_encoder", "rankingModel": model_name,
            "baseType": scorer.meta.get("base_type", "unknown")}
    if not pool:
        return {**base, "totalEvaluated": 0, "historySize": 0, "recommendations": [], "latencyMs": 0.0}

    ev_by_id = {str(e["eventId"]): e for e in pool}
    hist_ids = [str(x) for x in [*student.get("registeredEventIds", []), *student.get("pastEvents", [])]]
    attended = history_labels([h for h in hist_ids if h in ev_by_id], ev_by_id)
    for h in hist_ids:                       # pastEvents may also hold plain category names
        if h not in ev_by_id and h and h not in attended and not h.startswith("evt_"):
            attended.append(h)
    attended = attended[:5]
    seen = set(hist_ids)

    cands = [e for e in pool if not (exclude_seen and str(e["eventId"]) in seen)]
    if not cands:
        return {**base, "totalEvaluated": len(pool), "historySize": len(seen), "recommendations": [],
                "latencyMs": round((time.perf_counter() - t0) * 1000, 1)}

    logits = scorer.score_events(student, cands, attended)
    probs = sigmoid(logits)
    items = []
    for ev, lg, pr in zip(cands, logits, probs):
        ok, reason = check_eligibility(student, ev)
        ex = explain(student, ev)
        primary = f"Strong preference match ({pr * 100:.0f}%) for your profile"
        if ex["matchedInterests"]:
            primary = f"Matches your interests in {', '.join(ex['matchedInterests'][:2])}"
        secondary = []
        if ex["matchedSkills"]:
            secondary.append(f"Mentions your skills: {', '.join(ex['matchedSkills'][:3])}")
        if attended and ev.get("category") in attended:
            secondary.append(f"Similar to {ev['category']} events you attended")
        items.append({
            "event": ev,
            "score": {
                "finalScore": round(float(pr), 4),
                "rankBertScore": round(float(lg), 4),
                "matchedSkills": ex["matchedSkills"],
                "matchedInterests": ex["matchedInterests"],
                "extractedKeywords": ex["keywords"],
            },
            "primaryReason": primary,
            "secondaryReasons": secondary,
            "isEligible": ok,
            **({"ineligibilityReason": reason} if reason else {}),
        })
    eligible = [i for i in items if i["isEligible"]]
    items = eligible or items
    items.sort(key=lambda i: i["score"]["rankBertScore"], reverse=True)
    items = items[: max(1, int(top_n))]
    for rank, it in enumerate(items, 1):
        it["score"]["rank"] = rank
    return {**base, "totalEvaluated": len(pool), "historySize": len(seen), "recommendations": items,
            "latencyMs": round((time.perf_counter() - t0) * 1000, 1)}
