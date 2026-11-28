# Careerra - RankBERT pipeline (the only recommendation algorithm)

RankBERT = BERT cross-encoder: `[CLS] student profile [SEP] event text [SEP] -> relevance logit`.
Events are ranked only by this score. Eligibility (branch/year/CGPA) is a hard filter; matched
interests/skills on the website are text-overlap explanations and never affect ranking.

## Run
```
pip install -r ml_pipeline/requirements.txt
python ml_pipeline/run_all.py            # data -> preprocess -> split -> fine-tune -> evaluate -> demo
python ml_pipeline/7_deployment.py       # API on :5001   (or: npm run ml:serve)
npm run dev                              # website on :3000
```
**Internet is required once** for `run_all.py`: it downloads the pretrained base
(`cross-encoder/ms-marco-MiniLM-L-6-v2`, override with `CAREERRA_RANKBERT_BASE` or `--base <folder>`)
and fine-tunes it. If the base cannot be loaded, training stops. A BERT trained from scratch on this
small dataset does not learn the task (`--allow-scratch` exists for smoke tests only).

## Files
| file | purpose |
|---|---|
| `2_data_preprocessing.py` | clean users / events / registrations |
| `3_feature_engineering.py` | 80/20 split, BERT text preview (`data/features/rankbert_text_preview.csv`) |
| `4_train_rankbert.py` | fine-tune RankBERT (BCE, re-sampled negatives, best epoch by validation NDCG@10) -> `models/rankbert/` |
| `evaluate_rankbert.py` | NDCG / Precision / Recall / MAP / HitRate @5,@10, MRR, AUC, coverage, latency -> `models/metrics.json` |
| `6_prediction.py` | CLI demo |
| `7_deployment.py` | Flask API: `/health /model /metrics POST /recommend /recommend/<id>` |
| `rankbert.py` | shared library (text building, model, metrics, `recommend`) |

## Evaluation protocol
Per test student: candidates = events not registered in TRAIN; relevant = held-out TEST registrations
(never used for training or epoch selection). Synthetic data is generated from interest overlap, so
absolute numbers are optimistic; compare with the `random_ranking_reference` stored in `metrics.json`.

## Website
`POST /api/recommendations` -> Python `/recommend` (503 if offline, no other fallback).
`GET /api/rankbert/metrics` serves `models/metrics.json`; the Recommendations tab shows it as a dashboard.
