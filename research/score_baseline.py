"""Score frozen baseline predictions against independent reference dimensions."""
import argparse
import csv
import json
import math


def read_rows(path):
    with open(path, newline="", encoding="utf-8") as handle:
        rows = {}
        for row in csv.DictReader(handle):
            key = (row["capture_id"], row["feature_id"])
            if not all(key) or key in rows:
                raise ValueError(f"Empty or duplicate key: {key}")
            rows[key] = row
        return rows


def finite(value):
    result = float(value)
    if not math.isfinite(result):
        raise ValueError("Non-finite measurement")
    return result


def score(truth, predictions):
    if not truth:
        raise ValueError("No expected features")
    if predictions.keys() - truth.keys():
        raise ValueError("Unexpected prediction key")
    errors = []
    missing = failed = passed = 0
    for key, reference in truth.items():
        target = finite(reference["reference_mm"])
        tolerance = finite(reference["tolerance_mm"])
        if target <= 0 or tolerance <= 0:
            raise ValueError("Reference and tolerance must be positive")
        prediction = predictions.get(key)
        if prediction is None:
            missing += 1
            continue
        status = prediction["status"]
        if status in ("missing", "failed"):
            if prediction["estimate_mm"].strip():
                raise ValueError("Unmeasured feature cannot contain an estimate")
            missing += status == "missing"
            failed += status == "failed"
        elif status == "measured":
            estimate = finite(prediction["estimate_mm"])
            if estimate <= 0:
                raise ValueError("Estimate must be positive")
            error = estimate - target
            errors.append(error)
            passed += abs(error) <= tolerance
        else:
            raise ValueError(f"Unknown status: {status}")
    n = len(errors)
    total = len(truth)
    return {
        "expected": total, "measured": n, "missing": missing, "failed": failed,
        "coverage": n / total, "pass_fraction_all_expected": passed / total,
        "bias_mm": sum(errors) / n if n else None,
        "mae_mm": sum(map(abs, errors)) / n if n else None,
        "rmse_mm": math.sqrt(sum(e * e for e in errors) / n) if n else None,
        "max_abs_error_mm": max(map(abs, errors)) if n else None,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("truth")
    parser.add_argument("predictions")
    args = parser.parse_args()
    print(json.dumps(score(read_rows(args.truth), read_rows(args.predictions)),
                     indent=2, allow_nan=False))
