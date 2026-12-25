"""Build a compact evaluation run from public BANKING77 utterances."""

from pathlib import Path
from hashlib import sha256
from urllib.request import urlopen
from io import StringIO
import re
import unicodedata
import csv
import json

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import ComplementNB
from sklearn.pipeline import make_pipeline

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://raw.githubusercontent.com/PolyAI-LDN/task-specific-datasets/master/banking_data/"
DIGESTS = {
    "train": "b06e26ac675513959a63135f11b94ea7786ed02da65db93a5650d8838cbc664b",
    "test": "d12d6e3bc4c3103966ae786dc435913c0c563dfa328f5a3646d0e62cfeeb474d",
}
INTENTS = {
    "pending_transfer": "Pending",
    "failed_transfer": "Failed",
    "declined_transfer": "Declined",
    "transfer_not_received_by_recipient": "Missing",
    "transfer_timing": "Timing",
    "cancel_transfer": "Cancel",
}


def read(split):
    local = ROOT / f"{split}.csv"
    if local.exists():
        raw = local.read_bytes()
    else:
        with urlopen(BASE + split + ".csv", timeout=60) as response:
            raw = response.read()
    if sha256(raw).hexdigest() != DIGESTS[split]:
        raise ValueError(f"Unexpected {split} digest")
    rows = csv.DictReader(StringIO(raw.decode("utf8")))
    return [
        (i, r["text"], INTENTS[r["category"]])
        for i, r in enumerate(rows, 1)
        if r["category"] in INTENTS
    ]


def models():
    return {
        "Word LR": make_pipeline(
            TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True),
            LogisticRegression(C=8, max_iter=500),
        ),
        "Char LR": make_pipeline(
            TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=2),
            LogisticRegression(C=8, max_iter=500),
        ),
        "Bayes": make_pipeline(
            TfidfVectorizer(ngram_range=(1, 2)), ComplementNB(alpha=0.2)
        ),
    }


def fingerprint(text):
    normalized = unicodedata.normalize("NFKC", text).casefold()
    return " ".join(re.findall(r"\w+", normalized))


def disjoint_training(train, test):
    """Filter by utterance only. Reference labels never influence the split."""
    reserved = {fingerprint(text) for _, text, _ in test}
    return [row for row in train if fingerprint(row[1]) not in reserved]


def build():
    source = read("train")
    test = read("test")
    train = disjoint_training(source, test)
    print(len(source) - len(train), "overlapping training examples removed")
    cases = [
        {"id": f"B-{i:04}", "text": text, "gold": label, "votes": []}
        for i, text, label in test
    ]
    estimators = models()
    for name, model in estimators.items():
        model.fit([x for _, x, _ in train], [y for _, _, y in train])
        for case, probs in zip(
            cases, model.predict_proba([c["text"] for c in cases]), strict=True
        ):
            case["votes"].append(
                {
                    "label": str(model.classes_[probs.argmax()]),
                    "score": round(float(probs.max()), 5),
                }
            )
        print(
            name,
            sum(c["votes"][-1]["label"] == c["gold"] for c in cases),
            "/",
            len(test),
        )
    print(len(train), "training utterances")
    return {
        "labels": list(INTENTS.values()),
        "models": list(estimators),
        "cases": cases,
    }


if __name__ == "__main__":
    (ROOT / "src" / "run.json").write_text(
        json.dumps(build(), ensure_ascii=False, indent=2) + "\n",
        encoding="utf8",
        newline="\n",
    )
