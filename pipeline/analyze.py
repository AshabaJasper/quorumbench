"""Ask one question of the saved run: does a committee of three models beat one
model that is allowed to say "not sure"?

Rule kept throughout: anything that is *chosen* (which single model is best, the
calibration temperature, the cutoff) is chosen on out-of-fold predictions for the
training questions. The test questions are only used to report the result.

    python pipeline/analyze.py          write src/analysis.json and docs/figures/
    python pipeline/analyze.py --check  recompute and compare with the saved file
"""

from pathlib import Path
import json
import math
import sys

import numpy as np
from scipy.optimize import minimize_scalar
from scipy.stats import beta
from sklearn.model_selection import StratifiedKFold, cross_val_predict

from train import INTENTS, ROOT, disjoint_training, models, read

SEED = 77
FOLDS = 5
BINS = 10
RESAMPLES = 10_000
DEFAULT_CUTOFF = 0.50  # the setting the web page opens with
TARGET_ERROR = 0.05  # "at most 1 in 20 wrong when it acts"
COMMITTEE = "Committee"
AVERAGE = "Averaged probabilities"
OUTPUT = ROOT / "src" / "analysis.json"
FIGURES = ROOT / "docs" / "figures"


# --- Building blocks ---------------------------------------------------------


def top_choice(probabilities):
    """The label index a model picks, and the probability it gives that label."""
    return probabilities.argmax(axis=1), probabilities.max(axis=1)


def committee_vote(labels, scores):
    """Strict majority vote. Rows are questions, columns are models.

    Returns the winning label and the mean score of the votes that backed it.
    With no majority the label is -1 and the confidence is NaN.
    The same rule is written in TypeScript as decide() in src/evaluate.ts.
    """
    picks = np.full(len(labels), -1)
    confidence = np.full(len(labels), np.nan)
    for row, (votes, marks) in enumerate(zip(labels, scores, strict=True)):
        names, counts = np.unique(votes, return_counts=True)
        if counts.max() > len(votes) / 2:
            picks[row] = names[counts.argmax()]
            confidence[row] = marks[votes == picks[row]].mean()
    return picks, confidence


def errors_by_coverage(confidence, correct):
    """Errors made when only the k most confident answers are kept, k = 1..n.

    Questions without an answer (NaN confidence) are never kept. Equal scores
    keep their original order.
    """
    answered = np.flatnonzero(~np.isnan(confidence))
    order = answered[np.argsort(-confidence[answered], kind="stable")]
    return np.cumsum(~correct[order])


def area_under_risk_coverage(errors, limit):
    """Mean error rate over every coverage from 1 question to `limit` questions."""
    kept = np.arange(1, limit + 1)
    return float((errors[:limit] / kept).mean())


def exact_interval(successes, total, level=0.95):
    """Clopper-Pearson interval: the exact binomial interval for a proportion."""
    tail = (1 - level) / 2
    low = beta.ppf(tail, successes, total - successes + 1) if successes else 0.0
    high = (
        beta.ppf(1 - tail, successes + 1, total - successes)
        if successes < total
        else 1.0
    )
    return float(low), float(high)


def reliability(confidence, correct, bins=BINS):
    """Group answers by stated confidence and compare with how often they are right.

    Returns the non-empty bins and the expected calibration error: the average gap
    between confidence and accuracy, weighted by the number of answers per bin.
    """
    keep = ~np.isnan(confidence)
    confidence, correct = confidence[keep], correct[keep]
    index = np.minimum((confidence * bins).astype(int), bins - 1)
    table, gap = [], 0.0
    for b in range(bins):
        inside = index == b
        if not inside.any():
            continue
        said, was = confidence[inside].mean(), correct[inside].mean()
        table.append({"count": int(inside.sum()), "said": said, "was": was})
        gap += inside.mean() * abs(said - was)
    return table, float(gap)


def soften(probabilities, temperature):
    """Temperature scaling: below 1 sharpens the probabilities, above 1 flattens."""
    logs = np.log(np.clip(probabilities, 1e-12, 1)) / temperature
    raised = np.exp(logs - logs.max(axis=1, keepdims=True))
    return raised / raised.sum(axis=1, keepdims=True)


def fit_temperature(probabilities, truth):
    """The one temperature that makes the true labels most likely."""
    rows = np.arange(len(truth))

    def loss(log_temperature):
        scaled = soften(probabilities, math.exp(log_temperature))
        return -np.log(np.clip(scaled[rows, truth], 1e-12, 1)).mean()

    return math.exp(minimize_scalar(loss, bounds=(-3, 3), method="bounded").x)


def at_cutoff(confidence, correct, cutoff):
    """How many answers clear the cutoff, and how many of those are right."""
    kept = np.nan_to_num(confidence, nan=-1.0) >= cutoff - 1e-9
    return int(kept.sum()), int((kept & correct).sum())


def choose_cutoff(confidence, correct, target=TARGET_ERROR):
    """Lowest cutoff on a 0.01 grid whose kept answers meet the error target."""
    for step in range(101):
        kept, right = at_cutoff(confidence, correct, step / 100)
        if kept and (kept - right) / kept <= target:
            return step / 100
    return None


def paired_bootstrap(first, second, kept, resamples=RESAMPLES, seed=SEED):
    """Resample the questions and repeat the comparison each time.

    `first` and `second` are (confidence, correct) pairs for the same questions.
    Returns 95% intervals for "first minus second": in right answers when both keep
    `kept`, and in area under the risk-coverage curve (lower is better there).
    """
    rng = np.random.default_rng(seed)
    total = len(first[1])
    gaps = np.empty((resamples, 2))
    for i in range(resamples):
        draw = rng.integers(0, total, total)
        a = errors_by_coverage(first[0][draw], first[1][draw])
        b = errors_by_coverage(second[0][draw], second[1][draw])
        # A resample can hold fewer than `kept` answered questions.
        limit = min(len(a), len(b))
        depth = min(kept, limit)
        gaps[i] = (
            b[depth - 1] - a[depth - 1],
            area_under_risk_coverage(a, limit) - area_under_risk_coverage(b, limit),
        )
    right, area = np.quantile(gaps, [0.025, 0.975], axis=0).T
    return {"right": [float(x) for x in right], "area": [float(x) for x in area]}


# --- The study ---------------------------------------------------------------


def predictions():
    """Out-of-fold probabilities for training questions, plain ones for test."""
    test = read("test")
    train = disjoint_training(read("train"), test)
    names = sorted(INTENTS.values())  # scikit-learn orders classes this way
    code = {name: i for i, name in enumerate(names)}
    train_x = [text for _, text, _ in train]
    train_y = np.array([code[label] for _, _, label in train])
    test_x = [text for _, text, _ in test]
    test_y = np.array([code[label] for _, _, label in test])
    folds = StratifiedKFold(FOLDS, shuffle=True, random_state=SEED)
    fold_probs, test_probs = {}, {}
    for name, model in models().items():
        fold_probs[name] = cross_val_predict(
            model, train_x, train_y, cv=folds, method="predict_proba"
        )
        test_probs[name] = model.fit(train_x, train_y).predict_proba(test_x)
    return names, (fold_probs, train_y), (test_probs, test_y)


def confirm_saved_run(names, probabilities):
    """Refuse to analyse if src/run.json came from different models."""
    run = json.loads((ROOT / "src" / "run.json").read_text(encoding="utf8"))
    if run["models"] != list(probabilities):
        raise SystemExit("src/run.json lists other models. Run train.py first.")
    for column, probs in enumerate(probabilities.values()):
        picks, scores = top_choice(probs)
        for case, pick, score in zip(run["cases"], picks, scores, strict=True):
            vote = case["votes"][column]
            if vote["label"] != names[pick] or abs(vote["score"] - score) > 2e-5:
                raise SystemExit("src/run.json is out of date. Run train.py first.")


def answer_sets(probabilities, truth):
    """(confidence, correct) for each model, the committee and the average."""
    answers, labels, scores = {}, [], []
    for name, probs in probabilities.items():
        picks, confidence = top_choice(probs)
        # Same rounding as src/run.json, so the page and this file agree.
        confidence = confidence.round(5)
        answers[name] = (confidence, picks == truth)
        labels.append(picks)
        scores.append(confidence)
    picks, confidence = committee_vote(np.array(labels).T, np.array(scores).T)
    answers[COMMITTEE] = (confidence, picks == truth)
    picks, confidence = top_choice(np.mean(list(probabilities.values()), axis=0))
    answers[AVERAGE] = (confidence, picks == truth)
    return answers


def compare(answers, kept, single):
    """Everyone keeps the same number of answers. How many are right?"""
    limit = min(len(errors_by_coverage(*a)) for a in answers.values())
    rows = {}
    for name, pair in answers.items():
        errors = errors_by_coverage(*pair)
        right = int(kept - errors[kept - 1])
        rows[name] = {
            "right": right,
            "interval": exact_interval(right, kept),
            "answered": len(errors),
            "rightOnAll": int(pair[1].sum()),
            "area": area_under_risk_coverage(errors, limit),
        }
    return {
        "questions": len(answers[single][1]),
        "kept": kept,
        "areaLimit": limit,
        "single": single,
        "methods": rows,
        "committeeMinusSingle": paired_bootstrap(
            answers[COMMITTEE], answers[single], kept
        ),
    }


def shared_mistakes(answers, single, others):
    """Of the questions the single model gets wrong, how many fool every model?"""
    wrong = ~answers[single][1]
    everyone = np.all([~answers[name][1] for name in others], axis=0)
    return {"single": int(wrong.sum()), "everyone": int((wrong & everyone).sum())}


def study():
    names, (fold_probs, train_y), (test_probs, test_y) = predictions()
    confirm_saved_run(names, test_probs)

    temperatures = {n: fit_temperature(p, train_y) for n, p in fold_probs.items()}
    fold = answer_sets(fold_probs, train_y)
    test = answer_sets(test_probs, test_y)
    fold_soft = answer_sets(
        {n: soften(p, temperatures[n]) for n, p in fold_probs.items()}, train_y
    )
    test_soft = answer_sets(
        {n: soften(p, temperatures[n]) for n, p in test_probs.items()}, test_y
    )

    # The strongest single model is picked on training folds, never on the test set.
    limit = min(len(errors_by_coverage(*fold[n])) for n in [*fold_probs, COMMITTEE])
    single = min(
        fold_probs,
        key=lambda n: area_under_risk_coverage(errors_by_coverage(*fold[n]), limit),
    )

    def share(answers):
        return at_cutoff(*answers[COMMITTEE], DEFAULT_CUTOFF)[0]

    calibration = {}
    for name in [*fold_probs, COMMITTEE]:
        before, gap_before = reliability(*test[name])
        after, gap_after = reliability(*test_soft[name])
        calibration[name] = {
            "temperature": temperatures.get(name),
            "before": {"error": gap_before, "bins": before},
            "after": {"error": gap_after, "bins": after},
        }

    cutoffs = {}
    for name in [single, COMMITTEE]:
        cutoff = choose_cutoff(*fold[name])
        kept, right = at_cutoff(*fold[name], cutoff)
        test_kept, test_right = at_cutoff(*test[name], cutoff)
        cutoffs[name] = {
            "cutoff": cutoff,
            "fold": {"kept": kept, "right": right},
            "test": {
                "kept": test_kept,
                "right": test_right,
                "interval": exact_interval(test_right, test_kept),
            },
        }

    return {
        "settings": {
            "seed": SEED,
            "folds": FOLDS,
            "bins": BINS,
            "resamples": RESAMPLES,
            "defaultCutoff": DEFAULT_CUTOFF,
            "targetError": TARGET_ERROR,
        },
        "trainQuestions": len(train_y),
        "testQuestions": len(test_y),
        "test": compare(test, share(test), single),
        "testCalibrated": compare(test_soft, share(test), single),
        "folds": compare(fold, share(fold), single),
        "foldsCalibrated": compare(fold_soft, share(fold), single),
        "mistakes": shared_mistakes(test, single, fold_probs),
        "calibration": calibration,
        "cutoffs": cutoffs,
        "curves": {
            name: [int(e) for e in errors_by_coverage(*test[name])]
            for name in [*fold_probs, COMMITTEE]
        },
    }


def tidy(value):
    if isinstance(value, dict):
        return {k: tidy(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [tidy(v) for v in value]
    return round(float(value), 4) if isinstance(value, (float, np.floating)) else value


def differences(saved, fresh, path="", tolerance=2e-3):
    """Where two results disagree. Small float drift between machines is allowed."""
    if isinstance(saved, dict) and isinstance(fresh, dict) and saved.keys() == fresh.keys():
        return [d for k in saved for d in differences(saved[k], fresh[k], f"{path}/{k}", tolerance)]
    if isinstance(saved, list) and isinstance(fresh, list) and len(saved) == len(fresh):
        return [
            d
            for i, (a, b) in enumerate(zip(saved, fresh, strict=True))
            for d in differences(a, b, f"{path}/{i}", tolerance)
        ]
    if isinstance(saved, float) and isinstance(fresh, float):
        return [] if abs(saved - fresh) <= tolerance else [f"{path}: {saved} != {fresh}"]
    return [] if saved == fresh else [f"{path}: {saved} != {fresh}"]


def show(result):
    for part in ("folds", "foldsCalibrated", "test", "testCalibrated"):
        block = result[part]
        print(f"\n{part}: each keeps its {block['kept']} most confident of {block['questions']}")
        for name, row in block["methods"].items():
            # From the counts: the saved interval is already rounded to four decimals,
            # and rounding it again for display can move the last digit.
            low, high = exact_interval(row["right"], block["kept"])
            print(
                f"  {name:23} right {row['right']:4}  ({row['right'] / block['kept']:.1%},"
                f" 95% interval {low:.1%} to {high:.1%})  area {row['area']:.4f}"
                f"  all {row['rightOnAll']}"
            )
        print("  committee minus", block["single"], block["committeeMinusSingle"])
    print("\ncalibration error on test questions")
    for name, row in result["calibration"].items():
        print(f"  {name:23} {row['before']['error']:.4f} -> {row['after']['error']:.4f}  T={row['temperature']}")
    print("\ncutoffs chosen on training folds")
    for name, row in result["cutoffs"].items():
        print(f"  {name:23} {row}")


if __name__ == "__main__":
    outcome = tidy(study())
    show(outcome)
    if "--check" in sys.argv[1:]:
        problems = differences(json.loads(OUTPUT.read_text(encoding="utf8")), outcome)
        if problems:
            raise SystemExit("src/analysis.json is out of date:\n" + "\n".join(problems[:20]))
        print("\nsrc/analysis.json matches a fresh run")
    else:
        OUTPUT.write_text(json.dumps(outcome, indent=1) + "\n", encoding="utf8", newline="\n")
        from figures import draw  # matplotlib is only needed when writing

        draw(outcome, FIGURES)
