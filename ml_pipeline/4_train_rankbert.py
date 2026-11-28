"""Step 4 - Fine-tune RankBERT (BERT cross-encoder) on the TRAIN registrations.

    python ml_pipeline/4_train_rankbert.py
    python ml_pipeline/4_train_rankbert.py --epochs 4 --lr 2e-5
    CAREERRA_RANKBERT_BASE=scratch python ml_pipeline/4_train_rankbert.py     # fully offline

Procedure
  1. Carve a 15 % inner validation split out of the TRAIN registrations (test is never touched).
  2. Every epoch re-samples negatives, trains with BCE-with-logits, then measures NDCG@10 on the
     validation split. Epoch 0 = the base model before any training (zero-shot for a pretrained one).
  3. The epoch with the best validation NDCG@10 is saved to models/rankbert/.

Base model: cfg.RANKBERT_BASE (Hugging Face id / local folder). If it cannot be loaded the script stops
(a BERT trained from scratch on this small dataset does not learn the task; --allow-scratch is for smoke tests).
"""
import argparse
import os

os.environ.setdefault("HF_HUB_ETAG_TIMEOUT", "8")        # fail fast when offline
os.environ.setdefault("HF_HUB_DOWNLOAD_TIMEOUT", "30")
import copy
import datetime as dt
import json
import random
import time

import config as cfg
import numpy as np
import pandas as pd
import rankbert as rb
import torch
from sklearn.model_selection import train_test_split
from transformers import (AutoModelForSequenceClassification, AutoTokenizer, BertConfig, BertForSequenceClassification,
                          BertTokenizerFast, get_linear_schedule_with_warmup)


def set_seed(seed):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def build_scratch(texts, max_len):
    """Small BERT + WordPiece vocabulary learned from the pipeline's own text."""
    from tokenizers import BertWordPieceTokenizer
    wp = BertWordPieceTokenizer(lowercase=True)
    wp.train_from_iterator(texts, vocab_size=cfg.SCRATCH_ARCH["vocab_size"], min_frequency=1,
                           special_tokens=["[PAD]", "[UNK]", "[CLS]", "[SEP]", "[MASK]"])
    tmp = cfg.MODELS_DIR / "_vocab_tmp"
    tmp.mkdir(parents=True, exist_ok=True)
    wp.save_model(str(tmp))
    tok = BertTokenizerFast(vocab_file=str(tmp / "vocab.txt"), do_lower_case=True)
    conf = BertConfig(vocab_size=tok.vocab_size, max_position_embeddings=max(256, max_len + 8),
                      num_labels=1, **{k: v for k, v in cfg.SCRATCH_ARCH.items() if k != "vocab_size"})
    return BertForSequenceClassification(conf), tok


def load_base(corpus, force=None, allow_scratch=False):
    base = force or cfg.RANKBERT_BASE
    if base != "scratch":
        try:
            tok = AutoTokenizer.from_pretrained(base)
            model = AutoModelForSequenceClassification.from_pretrained(base, num_labels=1, ignore_mismatched_sizes=True)
            return model, tok, base, "pretrained"
        except Exception as exc:  # no internet / bad id
            if not allow_scratch:
                raise SystemExit(
                    f"\nCould not load the pretrained base '{base}' ({type(exc).__name__}: {exc}).\n"
                    "Connect to the internet (Hugging Face), or point CAREERRA_RANKBERT_BASE / --base to a local "
                    "BERT folder. A BERT trained from scratch on this small dataset does NOT learn the task, so it "
                    "is only used if you explicitly pass --allow-scratch (smoke tests only).")
            print(f"[warn] could not load pretrained base '{base}'; using a small from-scratch BERT (--allow-scratch).")
    model, tok = build_scratch(corpus, cfg.SCRATCH_HPARAMS["max_len"])
    return model, tok, "scratch-bert-small", "scratch"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int)
    ap.add_argument("--batch-size", type=int)
    ap.add_argument("--lr", type=float)
    ap.add_argument("--allow-scratch", action="store_true", help="allow the untrained-from-scratch fallback (smoke tests only)")
    ap.add_argument("--base", help="HF id / local folder / 'scratch' (default: CAREERRA_RANKBERT_BASE)")
    args = ap.parse_args()

    set_seed(cfg.RANDOM_SEED)
    users = rb.users_from_df(pd.read_csv(cfg.PROCESSED_DIR / "users.csv", dtype={"id": str}))
    events = rb.events_from_df(pd.read_csv(cfg.PROCESSED_DIR / "events.csv", dtype={"id": str}))
    train_regs = pd.read_csv(cfg.FEATURES_DIR / "train_regs.csv", dtype={"user_id": str, "event_id": str})

    inner_train, val = train_test_split(train_regs, test_size=cfg.VAL_SIZE, random_state=cfg.RANDOM_SEED + 1)
    inner_hist = rb.history_by_user(inner_train)

    corpus = [rb.event_text(e) for e in events] + [rb.student_query(u, ["x"]) for u in users]
    model, tok, base_name, base_type = load_base(corpus, args.base, args.allow_scratch)
    hp = dict(cfg.PRETRAINED_HPARAMS if base_type == "pretrained" else cfg.SCRATCH_HPARAMS)
    for k, v in (("epochs", args.epochs), ("batch_size", args.batch_size), ("lr", args.lr)):
        if v is not None:
            hp[k] = v
    max_len = int(hp["max_len"])
    device = rb._device()
    model.to(device)
    print(f"Base: {base_name} ({base_type}) | device={device} | hparams={hp}")
    print(f"Users={len(users)} events={len(events)} | inner-train regs={len(inner_train)} | val regs={len(val)}")

    def val_metrics():
        model.eval()
        scorer = rb.RankBERT(model, tok, {}, max_len)
        scorer.device = device
        return rb.evaluate_ranking(scorer, users, events, inner_train, val, (10,))

    history = []
    m = val_metrics()
    history.append({"epoch": 0, "train_loss": None, "val_ndcg@10": m["ndcg@10"], "val_hit_rate@10": m["hit_rate@10"],
                    "val_mrr": m["mrr"], "val_auc": m["auc"]})
    print(f"epoch 0 (before training) | val NDCG@10={m['ndcg@10']:.4f} AUC={m['auc']:.4f}")

    best = {"ndcg": m["ndcg@10"], "epoch": 0, "state": copy.deepcopy(model.state_dict())}
    opt = torch.optim.AdamW(model.parameters(), lr=hp["lr"], weight_decay=0.01)
    rng = random.Random(cfg.RANDOM_SEED)
    n_pairs = len(rb.build_train_pairs(users, events, inner_hist, random.Random(0)))
    steps = hp["epochs"] * int(np.ceil(n_pairs / hp["batch_size"]))
    sched = get_linear_schedule_with_warmup(opt, int(hp["warmup"] * steps), steps)
    loss_fn = torch.nn.BCEWithLogitsLoss()

    for epoch in range(1, hp["epochs"] + 1):
        t0 = time.time()
        pairs = rb.build_train_pairs(users, events, inner_hist, rng)
        model.train()
        total = 0.0
        for s in range(0, len(pairs), hp["batch_size"]):
            batch = pairs[s:s + hp["batch_size"]]
            enc = tok([b[0] for b in batch], [b[1] for b in batch], truncation="longest_first",
                      max_length=max_len, padding=True, return_tensors="pt").to(device)
            y = torch.tensor([float(b[2]) for b in batch], device=device)
            loss = loss_fn(model(**enc).logits.reshape(-1), y)
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            sched.step()
            total += loss.item() * len(batch)
        m = val_metrics()
        history.append({"epoch": epoch, "train_loss": total / len(pairs), "val_ndcg@10": m["ndcg@10"],
                        "val_hit_rate@10": m["hit_rate@10"], "val_mrr": m["mrr"], "val_auc": m["auc"]})
        flag = ""
        if m["ndcg@10"] > best["ndcg"]:
            best = {"ndcg": m["ndcg@10"], "epoch": epoch, "state": copy.deepcopy(model.state_dict())}
            flag = "  <- best"
        print(f"epoch {epoch}/{hp['epochs']} | loss={total/len(pairs):.4f} | val NDCG@10={m['ndcg@10']:.4f} "
              f"AUC={m['auc']:.4f} | {time.time()-t0:.0f}s{flag}")

    model.load_state_dict(best["state"])
    cfg.RANKBERT_DIR.mkdir(parents=True, exist_ok=True)
    model.cpu().save_pretrained(cfg.RANKBERT_DIR)
    tok.save_pretrained(cfg.RANKBERT_DIR)
    tmp = cfg.MODELS_DIR / "_vocab_tmp"
    if tmp.exists():
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)
    meta = {
        "algorithm": "RankBERT (BERT cross-encoder, pointwise BCE fine-tuning)",
        "base_model": base_name, "base_type": base_type,
        "pretrained": base_type == "pretrained",
        "dataset": cfg.DATASET, "max_len": max_len, "neg_ratio": cfg.RANKBERT_NEG_RATIO,
        "hparams": hp, "seed": cfg.RANDOM_SEED,
        "best_epoch": best["epoch"], "best_val_ndcg@10": best["ndcg"],
        "n_train_pairs_per_epoch": n_pairs, "n_users": len(users), "n_events": len(events),
        "n_params": int(sum(p.numel() for p in model.parameters())),
        "trained_at": dt.datetime.now().isoformat(timespec="seconds"),
        "training_history": history,
    }
    cfg.RANKBERT_META_PATH.write_text(json.dumps(meta, indent=2))
    print(f"\nSaved RankBERT -> {cfg.RANKBERT_DIR} (best epoch {best['epoch']}, val NDCG@10={best['ndcg']:.4f})")


if __name__ == "__main__":
    main()
