"""
Trains the effort model that PlanCost shows next to COCOMO I and COCOMO II.

Run from the repository root:

    pip install -r ml/requirements.txt
    python ml/train.py

Steps:
  1. Load the COCOMO81 dataset (ml/data/cocomo81.csv): 63 real projects, each with its size (KLOC),
     the 15 COCOMO I cost-driver ratings (VL..XH) and the effort actually spent (person-months).
     Every rating is turned into its multiplier with Boehm's table, the same table the app uses.
  2. Turn every project into numbers the model can learn from: ln(KLOC), ln(multiplier) for each driver
     and the COCOMO mode. Taking logs turns COCOMO's product  E = a x KLOC^b x EM1 x ... x EM15  into a
     straight-line sum.
  3. Model 1, ridge regression: learns one weight per feature. Ridge adds a small penalty (lambda) on
     large weights so the model does not memorise 63 projects.
  4. Model 2, k nearest neighbours (estimation by analogy): finds the 3 most similar past projects and
     scales their productivity (PM per KLOC) to the new project's size.
  5. Evaluation with leave-one-out cross-validation: train on 62 projects, predict the one left out,
     repeat 63 times. Lambda is chosen inside each training set only (nested), so the test project
     never influences the model that predicts it.
  6. Baseline: Boehm's published Intermediate COCOMO equation on the same projects.
     External test: the trained model predicts the 93 NASA projects in ml/data/nasa93.arff, which it
     never saw and which Boehm did not use either, so this comparison is fair to both.
  7. Write the trained weights, the metrics and the reference projects to
     src/engine/ml/effortModel.json, which the web app reads.

Only NumPy is used so every formula is visible in this file.
"""

from __future__ import annotations

import json
import math
import re
from datetime import date
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "ml" / "data" / "cocomo81.csv"
TEST = ROOT / "ml" / "data" / "nasa93.arff"
OUT = ROOT / "src" / "engine" / "ml" / "effortModel.json"

DRIVERS = ["RELY", "DATA", "CPLX", "TIME", "STOR", "VIRT", "TURN", "ACAP", "AEXP", "PCAP", "VEXP", "LEXP", "MODP", "TOOL", "SCED"]
LAMBDAS = [0.0, 0.1, 0.3, 1.0, 3.0, 10.0, 30.0]
K = 3

# Boehm's Intermediate COCOMO effort multipliers (same values as src/engine/estimation/cocomo1.ts).
MULTIPLIERS = {
    "RELY": {"vl": 0.75, "l": 0.88, "n": 1.0, "h": 1.15, "vh": 1.40},
    "DATA": {"l": 0.94, "n": 1.0, "h": 1.08, "vh": 1.16},
    "CPLX": {"vl": 0.70, "l": 0.85, "n": 1.0, "h": 1.15, "vh": 1.30, "xh": 1.65},
    "TIME": {"n": 1.0, "h": 1.11, "vh": 1.30, "xh": 1.66},
    "STOR": {"n": 1.0, "h": 1.06, "vh": 1.21, "xh": 1.56},
    "VIRT": {"l": 0.87, "n": 1.0, "h": 1.15, "vh": 1.30},
    "TURN": {"l": 0.87, "n": 1.0, "h": 1.07, "vh": 1.15},
    "ACAP": {"vl": 1.46, "l": 1.19, "n": 1.0, "h": 0.86, "vh": 0.71},
    "AEXP": {"vl": 1.29, "l": 1.13, "n": 1.0, "h": 0.91, "vh": 0.82},
    "PCAP": {"vl": 1.42, "l": 1.17, "n": 1.0, "h": 0.86, "vh": 0.70},
    "VEXP": {"vl": 1.21, "l": 1.10, "n": 1.0, "h": 0.90},
    "LEXP": {"vl": 1.14, "l": 1.07, "n": 1.0, "h": 0.95},
    "MODP": {"vl": 1.24, "l": 1.10, "n": 1.0, "h": 0.91, "vh": 0.82},
    "TOOL": {"vl": 1.24, "l": 1.10, "n": 1.0, "h": 0.91, "vh": 0.83},
    "SCED": {"vl": 1.23, "l": 1.08, "n": 1.0, "h": 1.04, "vh": 1.10},
}
MODES = {"org": "organic", "organic": "organic", "sd": "semidetached", "semidetached": "semidetached", "e": "embedded", "embedded": "embedded"}

# Intermediate COCOMO constants (Boehm 1981) for the baseline.
INTERMEDIATE = {"organic": (3.2, 1.05), "semidetached": (3.0, 1.12), "embedded": (2.8, 1.20)}


# ---------------------------------------------------------------- 1. load the data

def load_arff(path: Path) -> list[dict[str, object]]:
    """Reads a simple ARFF file (the PROMISE format) into a list of rows."""
    names: list[str] = []
    rows: list[dict[str, object]] = []
    in_data = False
    for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = raw.strip()
        if not line or line.startswith("%"):
            continue
        low = line.lower()
        if low.startswith("@attribute"):
            m = re.match(r"@attribute\s+('?)([^'\s]+)\1\s+(.*)", line, re.I)
            if m:
                names.append(m.group(2).lower())
        elif low.startswith("@data"):
            in_data = True
        elif in_data:
            values = [v.strip().strip("'\"") for v in line.split(",")]
            if len(values) != len(names):
                continue
            row: dict[str, object] = {}
            for n, v in zip(names, values):
                try:
                    row[n] = float(v)
                except ValueError:
                    row[n] = v.lower()
            rows.append(row)
    return rows


def load_csv(path: Path) -> list[dict[str, object]]:
    """Reads a CSV file with a header row; numbers become floats, text becomes lower case."""
    import csv

    rows: list[dict[str, object]] = []
    with path.open(encoding="utf-8", newline="") as f:
        for raw in csv.DictReader(f):
            row: dict[str, object] = {}
            for k, v in raw.items():
                v = (v or "").strip()
                try:
                    row[k.strip().lower()] = float(v)
                except ValueError:
                    row[k.strip().lower()] = v.lower()
            rows.append(row)
    return rows


def load(path: Path) -> list[dict[str, object]]:
    return load_csv(path) if path.suffix.lower() == ".csv" else load_arff(path)


def multiplier(driver: str, value: object) -> float:
    """A rating such as 'vh' becomes its multiplier; a number is already a multiplier."""
    if isinstance(value, float):
        return value
    return MULTIPLIERS[driver][str(value).replace("_", "").replace(" ", "")]


def project_table(rows: list[dict[str, object]]):
    """Size, effort, driver multipliers and (if present) the COCOMO mode for every project."""
    size_key = next(k for k in ("loc", "kloc", "equivphyskloc") if k in rows[0])
    effort_key = next(k for k in ("actual", "acteffort", "act_effort", "effort") if k in rows[0])
    mode_key = next((k for k in ("dev_mode", "mode") if k in rows[0]), None)
    kloc = np.array([float(r[size_key]) for r in rows])
    effort = np.array([float(r[effort_key]) for r in rows])
    ems = np.array([[multiplier(d, r[d.lower()]) for d in DRIVERS] for r in rows])
    modes = [MODES.get(str(r[mode_key]).replace("-", "").replace("_", "")) if mode_key else None for r in rows]
    return kloc, effort, ems, modes


# ---------------------------------------------------------------- 2. features

def features(kloc: np.ndarray, ems: np.ndarray) -> np.ndarray:
    """One row per project: [ln KLOC, ln EM_RELY, ..., ln EM_SCED]. The analogy model (kNN) uses these."""
    return np.column_stack([np.log(kloc), np.log(ems)])


MODE_FEATURES = ["semidetached", "embedded", "semidetached*lnKLOC", "embedded*lnKLOC"]


def ridge_features(kloc: np.ndarray, ems: np.ndarray, modes: list[str | None]) -> tuple[np.ndarray, list[str]]:
    """
    The regression also gets the COCOMO mode, because COCOMO itself gives every mode its own a and b.
    Organic is the reference; two 0/1 columns mark semi-detached and embedded (they shift ln a), and
    two more multiply them by ln KLOC (they shift the size exponent b).
    Without a mode column the model falls back to the 16 base features.
    """
    names = ["lnKLOC"] + [f"ln{d}" for d in DRIVERS]
    X = features(kloc, ems)
    if not all(m in INTERMEDIATE for m in modes):
        return X, names
    sd = np.array([m == "semidetached" for m in modes], dtype=float)
    em = np.array([m == "embedded" for m in modes], dtype=float)
    lk = np.log(kloc)
    return np.column_stack([X, sd, em, sd * lk, em * lk]), names + MODE_FEATURES


# ---------------------------------------------------------------- 3. ridge regression

def ridge_fit(X: np.ndarray, y: np.ndarray, lam: float) -> np.ndarray:
    """
    Closed-form ridge regression:  beta = (X1' X1 + lam * P)^-1  X1' y,
    where X1 is X with a column of ones in front (the intercept) and P is the identity
    with a 0 for the intercept, so the intercept is never penalised.
    """
    X1 = np.column_stack([np.ones(len(X)), X])
    P = np.eye(X1.shape[1])
    P[0, 0] = 0.0
    return np.linalg.solve(X1.T @ X1 + lam * P, X1.T @ y)


def ridge_predict(beta: np.ndarray, X: np.ndarray) -> np.ndarray:
    """Predicted effort in PM: exp(intercept + sum(weight x feature))."""
    return np.exp(beta[0] + X @ beta[1:])


def choose_lambda(X: np.ndarray, y: np.ndarray) -> float:
    """Picks the lambda with the lowest leave-one-out error on the given training projects only."""
    best, best_err = LAMBDAS[0], math.inf
    for lam in LAMBDAS:
        errs = []
        for i in range(len(X)):
            keep = np.arange(len(X)) != i
            beta = ridge_fit(X[keep], y[keep], lam)
            errs.append(abs(math.exp(y[i]) - ridge_predict(beta, X[i : i + 1])[0]) / math.exp(y[i]))
        err = float(np.mean(errs))
        if err < best_err:
            best, best_err = lam, err
    return best


# ---------------------------------------------------------------- 4. k nearest neighbours

def knn_predict(X_train, kloc_train, effort_train, x, kloc_new, mean, std, k=K):
    """
    Distance = Euclidean distance between standardised feature rows (every feature has the same weight).
    Prediction = mean productivity of the k nearest projects (PM per KLOC) x the new project's KLOC.
    """
    z_train = (X_train - mean) / std
    z = (x - mean) / std
    dist = np.sqrt(((z_train - z) ** 2).sum(axis=1))
    nearest = np.argsort(dist)[:k]
    productivity = float(np.mean(effort_train[nearest] / kloc_train[nearest]))
    return productivity * kloc_new, nearest, dist[nearest]


# ---------------------------------------------------------------- 5. metrics

def metrics(actual: np.ndarray, predicted: np.ndarray) -> dict[str, float]:
    """MMRE = mean |actual - predicted| / actual;  MdMRE = its median;  PRED(25) = share of projects with MRE <= 25%."""
    mre = np.abs(actual - predicted) / actual
    return {
        "mmre": round(float(np.mean(mre)), 4),
        "mdmre": round(float(np.median(mre)), 4),
        "pred25": round(float(np.mean(mre <= 0.25)), 4),
    }


def cross_validate(X, Xk, y, kloc, effort, ems, modes):
    """Nested leave-one-out: returns the out-of-sample predictions of every method and their metrics."""
    n = len(y)
    ridge_pred = np.zeros(n)
    knn_pred = np.zeros(n)
    chosen = []
    for i in range(n):
        keep = np.arange(n) != i
        lam = choose_lambda(X[keep], y[keep])
        chosen.append(lam)
        beta = ridge_fit(X[keep], y[keep], lam)
        ridge_pred[i] = ridge_predict(beta, X[i : i + 1])[0]
        mean, std = Xk[keep].mean(axis=0), Xk[keep].std(axis=0)
        std[std == 0] = 1.0
        knn_pred[i] = knn_predict(Xk[keep], kloc[keep], effort[keep], Xk[i], kloc[i], mean, std)[0]

    # 6. Boehm's Intermediate COCOMO with published constants (no training).
    if all(m in INTERMEDIATE for m in modes):
        a_b = [INTERMEDIATE[m] for m in modes]
        baseline_note = "Intermediate COCOMO with each project's own mode"
    else:
        a_b = [INTERMEDIATE["semidetached"]] * n
        baseline_note = "Intermediate COCOMO, semi-detached constants (the dataset has no mode column)"
    cocomo_pred = np.array([a * k**b * float(np.prod(e)) for (a, b), k, e in zip(a_b, kloc, ems)])

    evaluation = {
        "method": "Nested leave-one-out cross-validation",
        "ridge": metrics(effort, ridge_pred),
        "knn": metrics(effort, knn_pred),
        "cocomo": metrics(effort, cocomo_pred),
        "cocomoNote": baseline_note,
        "lambdaChosen": {str(l): chosen.count(l) for l in LAMBDAS if chosen.count(l)},
    }
    predictions = {"ridge": ridge_pred, "knn": knn_pred, "cocomo": cocomo_pred}
    return predictions, evaluation


def fit_final(X, names, Xk, y, kloc, effort, ems, modes, evaluation):
    """7. The model the app uses: trained on all projects, lambda chosen by leave-one-out on all of them."""
    n = len(y)
    lam = choose_lambda(X, y)
    beta = ridge_fit(X, y, lam)
    mean, std = Xk.mean(axis=0), Xk.std(axis=0)
    std[std == 0] = 1.0
    return {
        "dataset": "COCOMO81 (Boehm 1981, PROMISE repository)",
        "trainedOn": date.today().isoformat(),
        "projects": n,
        "features": names,
        "lambda": lam,
        "intercept": round(float(beta[0]), 6),
        "weights": {name: round(float(w), 6) for name, w in zip(names, beta[1:])},
        "scaler": {
            "mean": [round(float(v), 6) for v in mean],
            "std": [round(float(v), 6) for v in std],
        },
        "k": K,
        "evaluation": evaluation,
        "reference": [
            {
                "id": i + 1,
                "kloc": round(float(kloc[i]), 3),
                "effort": round(float(effort[i]), 3),
                **({"mode": modes[i]} if modes[i] else {}),
                "multipliers": [round(float(v), 4) for v in ems[i]],
            }
            for i in range(n)
        ],
    }


def external_test(model, X_train, Xk_train, y_train, kloc_train, effort_train, path: Path) -> dict:
    """
    Trains on all training projects (as the app's model) and predicts every project of another dataset.
    Boehm's equation is scored on the same projects. Neither method has seen them.
    """
    kloc, effort, ems, modes = project_table(load(path))
    X, names = ridge_features(kloc, ems, modes)
    if names != model["features"]:
        raise ValueError(f"{path.name} needs the same columns as the training data (mode included)")
    beta = ridge_fit(X_train, y_train, model["lambda"])
    ridge_pred = ridge_predict(beta, X)
    Xk = features(kloc, ems)
    mean, std = Xk_train.mean(axis=0), Xk_train.std(axis=0)
    std[std == 0] = 1.0
    knn_pred = np.array([knn_predict(Xk_train, kloc_train, effort_train, Xk[i], kloc[i], mean, std)[0] for i in range(len(effort))])
    cocomo_pred = np.array([INTERMEDIATE[m][0] * k ** INTERMEDIATE[m][1] * float(np.prod(e)) for m, k, e in zip(modes, kloc, ems)])
    return {
        "dataset": "NASA93" if "nasa93" in path.name.lower() else path.stem,
        "projects": len(effort),
        "ridge": metrics(effort, ridge_pred),
        "knn": metrics(effort, knn_pred),
        "cocomo": metrics(effort, cocomo_pred),
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Train the PlanCost effort model.")
    parser.add_argument("--data", type=Path, default=DATA, help="CSV or ARFF file (default: ml/data/cocomo81.csv)")
    parser.add_argument("--out", type=Path, default=OUT, help="JSON output (default: src/engine/ml/effortModel.json)")
    parser.add_argument("--test", type=Path, default=TEST, help="Unseen projects for the external test (default: ml/data/nasa93.arff; 'none' skips it)")
    args = parser.parse_args()

    kloc, effort, ems, modes = project_table(load(args.data))
    X, names = ridge_features(kloc, ems, modes)
    Xk = features(kloc, ems)
    y = np.log(effort)
    print(f"Loaded {len(y)} projects from {args.data.name} ({len(names)} regression features)")

    _, evaluation = cross_validate(X, Xk, y, kloc, effort, ems, modes)
    model = fit_final(X, names, Xk, y, kloc, effort, ems, modes, evaluation)
    if str(args.test).lower() != "none" and args.test.exists():
        evaluation["external"] = external_test(model, X, Xk, y, kloc, effort, args.test)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(model, indent=2) + "\n", encoding="utf-8")

    print(f"Lambda chosen on all data: {model['lambda']}")
    print(f"Learned weights (intercept {model['intercept']:.3f}):")
    for name, w in model["weights"].items():
        print(f"  {name:20s} {w: .3f}")
    for name in ("ridge", "knn", "cocomo"):
        m = evaluation[name]
        print(f"{name:7s}  MMRE {m['mmre']:.3f}  MdMRE {m['mdmre']:.3f}  PRED(25) {m['pred25']:.3f}")
    if "external" in evaluation:
        ext = evaluation["external"]
        print(f"External test on {ext['projects']} unseen {ext['dataset']} projects:")
        for name in ("ridge", "knn", "cocomo"):
            m = ext[name]
            print(f"{name:7s}  MMRE {m['mmre']:.3f}  MdMRE {m['mdmre']:.3f}  PRED(25) {m['pred25']:.3f}")
    print(f"Wrote {args.out}")


if __name__ == "__main__":
    main()
