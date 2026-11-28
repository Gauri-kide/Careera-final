"""Step 7 - Deployment: Flask API serving RankBERT.

Run:   python ml_pipeline/7_deployment.py            (default http://localhost:5001)
Env:   ML_SERVICE_PORT=5001   FLASK_DEBUG=1 (optional)

Endpoints
  GET  /health                 status + loaded RankBERT checkpoint
  GET  /model                  checkpoint metadata (base model, epochs, training history)
  POST /recommend              app integration - body:
        { "student": UserProfile, "events": CollegeEvent[], "topN": 10 }
     returns RecommendationItem[] in the shape src/types.ts expects.
  GET  /recommend/<user_id>    recommendations for a student of the training data
  GET  /metrics                latest models/metrics.json (from evaluate_rankbert.py)
"""
import json
import os

import config as cfg
import pandas as pd
import rankbert as rb
from flask import Flask, jsonify, request

app = Flask(__name__)
SCORER = rb.RankBERT.load()                       # loaded once at start-up (fails loudly if not trained)

_users = rb.users_from_df(pd.read_csv(cfg.PROCESSED_DIR / "users.csv", dtype={"id": str}))
USERS = {u["uid"]: u for u in _users}
EVENTS = rb.events_from_df(pd.read_csv(cfg.PROCESSED_DIR / "events.csv", dtype={"id": str}))
HIST = rb.history_by_user(pd.read_csv(cfg.FEATURES_DIR / "train_regs.csv", dtype={"user_id": str, "event_id": str}))


@app.get("/health")
def health():
    return jsonify({
        "status": "ok", "algorithm": "rankbert",
        "model_loaded": True,
        "base_model": SCORER.meta.get("base_model"), "base_type": SCORER.meta.get("base_type"),
        "pretrained": SCORER.meta.get("pretrained"), "best_epoch": SCORER.meta.get("best_epoch"),
        "trained_at": SCORER.meta.get("trained_at"), "device": str(SCORER.device),
        "users": len(USERS), "events": len(EVENTS),
        "evaluation_available": cfg.EVAL_RESULTS_PATH.exists(),
    })


@app.get("/model")
def model_info():
    return jsonify(SCORER.meta)


@app.post("/recommend")
def recommend_post():
    body = request.get_json(silent=True) or {}
    student = body.get("student")
    if not isinstance(student, dict):
        return jsonify({"error": "`student` object is required"}), 400
    top_n = max(1, min(int(body.get("topN", 10)), 50))
    events = body.get("events")
    result = rb.recommend(SCORER, student, events if isinstance(events, list) else EVENTS, top_n=top_n)
    return jsonify({"engine": "rankbert", "studentUid": student.get("uid"), **result})


@app.get("/recommend/<user_id>")
def recommend_get(user_id):
    u = USERS.get(str(user_id))
    if u is None:
        return jsonify({"error": f"user {user_id} not found"}), 404
    top_n = max(1, min(request.args.get("top_n", 10, type=int), 50))
    res = rb.recommend(SCORER, {**u, "registeredEventIds": HIST.get(u["uid"], [])}, EVENTS, top_n=top_n)
    return jsonify({
        "user_id": user_id, "algorithm": "rankbert", "mode": res["mode"],
        "recommendations": [{"event_id": r["event"]["eventId"], "title": r["event"]["title"],
                             "score": r["score"]["finalScore"], "reason": r["primaryReason"]}
                            for r in res["recommendations"]],
    })


@app.get("/metrics")
@app.get("/evaluation")
def evaluation():
    if not cfg.EVAL_RESULTS_PATH.exists():
        return jsonify({"error": "run `python ml_pipeline/evaluate_rankbert.py` first"}), 404
    return jsonify(json.loads(cfg.EVAL_RESULTS_PATH.read_text()))


@app.get("/")
def home():
    return jsonify({"message": "Careerra RankBERT Event Recommendation API",
                    "endpoints": ["/health", "/model", "/metrics", "POST /recommend", "/recommend/<user_id>"]})


if __name__ == "__main__":
    print(f"Starting RankBERT API on http://localhost:{cfg.API_PORT}")
    app.run(host="0.0.0.0", port=cfg.API_PORT, debug=os.getenv("FLASK_DEBUG") == "1")
