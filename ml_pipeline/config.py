"""Central configuration for the Careerra RankBERT pipeline.

All paths are resolved from the project root, so every script works no matter
which folder it is launched from.
"""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
PROCESSED_DIR = DATA_DIR / "processed"
FEATURES_DIR = DATA_DIR / "features"
MODELS_DIR = ROOT / "models"

# "synthetic" (default) reads data/synthetic_*.csv.
# Run export_app_data.py and set CAREERRA_DATASET=app to train on real app data.
DATASET = os.getenv("CAREERRA_DATASET", "synthetic")
RAW_USERS = DATA_DIR / f"{DATASET}_users.csv"
RAW_EVENTS = DATA_DIR / f"{DATASET}_events.csv"
RAW_REGS = DATA_DIR / f"{DATASET}_registrations.csv"

# ---- Reproducibility / splits ------------------------------------------------
RANDOM_SEED = int(os.getenv("CAREERRA_SEED", "42"))
TEST_SIZE = 0.20      # 80 / 20 train-test split of registrations
VAL_SIZE = 0.15       # inner validation split carved out of TRAIN only (epoch selection)
EVAL_KS = (5, 10)
TOP_K = 10

# ---- RankBERT ----------------------------------------------------------------
# RankBERT = BERT cross-encoder: [CLS] student query [SEP] event text [SEP] -> relevance logit.
#
# Base checkpoint (fine-tuned by 4_train_rankbert.py):
#   * a Hugging Face id or local folder holding a BERT-style model  (pretrained, best quality)
#   * "scratch"  -> small BERT initialised randomly and trained only on the pipeline data
#                   (works fully offline; used automatically when the pretrained checkpoint
#                    cannot be downloaded)
RANKBERT_BASE = os.getenv("CAREERRA_RANKBERT_BASE", "cross-encoder/ms-marco-MiniLM-L-6-v2")
RANKBERT_DIR = MODELS_DIR / "rankbert"                 # fine-tuned checkpoint used for serving
RANKBERT_META_PATH = RANKBERT_DIR / "rankbert_meta.json"
EVAL_RESULTS_PATH = MODELS_DIR / "metrics.json"

RANKBERT_MAX_LEN = int(os.getenv("CAREERRA_RANKBERT_MAX_LEN", "192"))
RANKBERT_EVENT_CHARS = int(os.getenv("CAREERRA_RANKBERT_MAX_CHARS", "900"))
RANKBERT_NEG_RATIO = int(os.getenv("CAREERRA_RANKBERT_NEG_RATIO", "4"))   # negatives per positive

# Hyper-parameters per base type (override with env vars / CLI flags of 4_train_rankbert.py)
PRETRAINED_HPARAMS = {"epochs": 3, "batch_size": 16, "lr": 3e-5, "warmup": 0.1, "max_len": RANKBERT_MAX_LEN}
SCRATCH_HPARAMS = {"epochs": 20, "batch_size": 32, "lr": 3e-4, "warmup": 0.1, "max_len": 128}
SCRATCH_ARCH = {"hidden_size": 128, "num_hidden_layers": 2, "num_attention_heads": 4,
                "intermediate_size": 256, "vocab_size": 4000}

API_PORT = int(os.getenv("ML_SERVICE_PORT", "5001"))
