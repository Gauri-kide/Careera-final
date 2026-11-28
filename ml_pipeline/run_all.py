"""Run the whole RankBERT pipeline end-to-end, in order, from any folder.

    python ml_pipeline/run_all.py              # data -> preprocess -> split -> train -> evaluate -> demo
    python ml_pipeline/run_all.py --skip-data  # reuse the existing CSV files
    python ml_pipeline/run_all.py --serve      # ...and start the API afterwards
"""
import argparse
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent

STEPS = [
    (ROOT / "generate_synthetic_data.py", "Generate synthetic data"),
    (HERE / "2_data_preprocessing.py", "Preprocess"),
    (HERE / "3_feature_engineering.py", "80/20 split + RankBERT text features"),
    (HERE / "4_train_rankbert.py", "Fine-tune RankBERT"),
    (HERE / "evaluate_rankbert.py", "Evaluate RankBERT on held-out test set"),
    (HERE / "6_prediction.py", "Prediction demo"),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-data", action="store_true", help="do not regenerate synthetic data")
    ap.add_argument("--serve", action="store_true", help="start the Flask API when done")
    args = ap.parse_args()

    for script, label in STEPS:
        if args.skip_data and script.name == "generate_synthetic_data.py":
            continue
        print(f"\n{'=' * 78}\n>> {label}  ({script.name})\n{'=' * 78}", flush=True)
        t0 = time.time()
        proc = subprocess.run([sys.executable, str(script)], cwd=ROOT)
        if proc.returncode != 0:
            sys.exit(f"\nStep failed: {script.name}")
        print(f"[{label}: {time.time() - t0:.1f}s]")

    print("\nPipeline finished OK. RankBERT checkpoint: ./models/rankbert | results: ./models/metrics.json")
    if args.serve:
        subprocess.run([sys.executable, str(HERE / "7_deployment.py")], cwd=ROOT)


if __name__ == "__main__":
    main()
