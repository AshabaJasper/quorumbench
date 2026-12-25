"""Draw the README figures from the numbers in src/analysis.json.

    python pipeline/figures.py
"""

import json

import matplotlib

matplotlib.use("svg")
import matplotlib.pyplot as plt  # noqa: E402  (the backend must be set first)

from analyze import COMMITTEE, FIGURES, OUTPUT  # noqa: E402

PAGE, RAISED, LINE = "#0b0d10", "#12151a", "#252a31"
TEXT, MUTED, ACCENT = "#eceef1", "#9aa3ae", "#b49aff"
NAMES = {
    "Word LR": "Word patterns",
    "Char LR": "Letter patterns",
    "Bayes": "Word counts (Naive Bayes)",
    COMMITTEE: "Committee of three",
}
# Emphasis, not a rainbow: the two methods being compared stand out.
STYLES = {
    "Word LR": {"color": "#7f8995", "linestyle": (0, (5, 3)), "linewidth": 1.4},
    "Char LR": {"color": TEXT, "linestyle": "-", "linewidth": 2.2},
    "Bayes": {"color": "#7f8995", "linestyle": (0, (1, 2)), "linewidth": 1.6},
    COMMITTEE: {"color": ACCENT, "linestyle": "-", "linewidth": 2.6},
}
plt.rcParams.update(
    {
        "svg.hashsalt": "quorumbench",  # identical files on every run
        "font.size": 11,
        "text.color": TEXT,
        "axes.labelcolor": MUTED,
        "axes.edgecolor": LINE,
        "axes.facecolor": PAGE,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.grid": True,
        "axes.axisbelow": True,
        "grid.color": LINE,
        "grid.linewidth": 0.7,
        "figure.facecolor": PAGE,
        "xtick.color": MUTED,
        "ytick.color": MUTED,
        "legend.facecolor": RAISED,
        "legend.edgecolor": LINE,
    }
)


def save(figure, folder, name):
    folder.mkdir(parents=True, exist_ok=True)
    figure.savefig(folder / name, metadata={"Date": None})
    plt.close(figure)
    # matplotlib writes trailing spaces and native newlines; keep diffs clean.
    lines = (folder / name).read_text(encoding="utf8").splitlines()
    text = "\n".join(line.rstrip() for line in lines) + "\n"
    (folder / name).write_text(text, encoding="utf8", newline="\n")


def risk_coverage(result, folder):
    total, kept = result["testQuestions"], result["test"]["kept"]
    figure, axes = plt.subplots(figsize=(10, 5.2), layout="constrained")
    for name, errors in result["curves"].items():
        points = [(k / total * 100, e / k * 100) for k, e in enumerate(errors, 1)]
        points = points[total // 20 - 1 :]  # below 5% one mistake swings the rate
        axes.plot(*zip(*points), label=NAMES[name], **STYLES[name])
    axes.axvline(kept / total * 100, color=ACCENT, linewidth=1, linestyle=(0, (2, 3)))
    single = result["test"]["single"]
    rows = result["test"]["methods"]
    axes.annotate(
        f"Both handle {kept} of {total}:\n"
        f"committee {kept - rows[COMMITTEE]['right']} wrong, "
        f"{NAMES[single].lower()} {kept - rows[single]['right']} wrong",
        (84, 7),
        ha="right",
    )
    axes.set(
        xlim=(0, 100),
        ylim=(0, None),
        xlabel="Share of questions handled automatically (%)",
        ylabel="Share of handled questions it got wrong (%)",
    )
    axes.set_title("Lower is better: the committee and the best single model overlap", loc="left")
    axes.legend(loc="upper left")
    save(figure, folder, "risk-coverage.svg")


def equal_coverage(result, folder):
    block = result["test"]
    figure, axes = plt.subplots(figsize=(10, 3), layout="constrained")
    names = [n for n in STYLES if n in block["methods"]]
    names.sort(key=lambda n: block["methods"][n]["right"])
    for y, name in enumerate(names):
        row = block["methods"][name]
        low, high = (100 * v for v in row["interval"])
        color = STYLES[name]["color"]
        axes.plot([low, high], [y, y], color=color, linewidth=2)
        axes.plot(100 * row["right"] / block["kept"], y, "o", color=color, markersize=9)
        axes.annotate(f"{row['right']} right", (high, y), xytext=(8, -4), textcoords="offset points")
    axes.set_yticks(range(len(names)), [NAMES[n] for n in names], color=TEXT)
    axes.set(
        xlim=(86, 101),
        ylim=(-0.6, len(names) - 0.4),
        xlabel=f"Right answers among its {block['kept']} most confident (%), with 95% interval",
    )
    axes.set_title(f"Same workload for everyone: {block['kept']} of {block['questions']} questions", loc="left")
    save(figure, folder, "equal-coverage.svg")


def calibration(result, folder):
    figure, panels = plt.subplots(1, 4, figsize=(12, 3.6), sharey=True, layout="constrained")
    for axes, (name, row) in zip(panels, result["calibration"].items(), strict=True):
        axes.plot([0, 100], [0, 100], color=MUTED, linewidth=1, linestyle=(0, (2, 3)))
        for part, color, marker in (("before", MUTED, "o"), ("after", ACCENT, "s")):
            bins = row[part]["bins"]
            axes.plot(
                [100 * b["said"] for b in bins],
                [100 * b["was"] for b in bins],
                color=color,
                marker=marker,
                markersize=5,
                label=f"{part}: gap {100 * row[part]['error']:.1f} points",
            )
        axes.set_title(NAMES[name], loc="left", fontsize=11)
        axes.set(xlim=(0, 102), ylim=(0, 102), xlabel="Confidence it stated (%)")
        axes.legend(loc="lower right", fontsize=8.5)
    panels[0].set_ylabel("How often it was right (%)")
    save(figure, folder, "calibration.svg")


def draw(result, folder=FIGURES):
    risk_coverage(result, folder)
    equal_coverage(result, folder)
    calibration(result, folder)


if __name__ == "__main__":
    draw(json.loads(OUTPUT.read_text(encoding="utf8")))
