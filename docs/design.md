# Design notes

For a guided tour of the method, start with [how-it-works.md](how-it-works.md). This page records the rules, the file format and the reasons behind them.

## Page

- The title is the question. The answer sits under it, with two grids that show all 240 test questions as marks.
- One accent colour, violet, always means the committee. The best single model is near-white. The other models are grey with different dash patterns, so lines are never told apart by colour alone.
- Red means wrong and always comes with a cross. Amber means "sent to a person" and green means right, each with an icon or a word.
- In the mix-up grid, mistakes are the loudest cells, right answers are quiet and zeros are quieter still.
- On wide screens the controls stay pinned beside the results. On a phone nothing is pinned except the masthead.

## Voting rules

| Situation | Result | Label on the page |
| --- | --- | --- |
| More than half agree, confidence at or above the cutoff | Act | Right or Wrong |
| More than half agree, confidence below the cutoff | Person | "the confidence was only ..." |
| No topic has more than half the votes | Person | "No topic won more than half the votes" |
| A majority exists, but "All must agree" is on and one model differs | Person | "Most said ..., but not all ... agreed" |

Confidence is the mean score of the votes for the winner. The voting function never sees the true topic.

## File format

The browser accepts JSON up to 5 MB, with 2 to 12 labels, 2 to 7 models and up to 10,000 cases. The model name "Committee" is reserved. The file stays in the browser. Remove personal details first anyway.

```json
{
  "models": ["Model A", "Model B", "Model C"],
  "labels": ["Timing", "Missing"],
  "cases": [{
    "id": "demo-1",
    "text": "When should it arrive?",
    "gold": "Timing",
    "votes": [
      {"label": "Timing", "score": 0.8},
      {"label": "Timing", "score": 0.6},
      {"label": "Missing", "score": 0.9}
    ]
  }]
}
```

Each case needs a unique `id`, the true topic as `gold`, and one vote per model in the order of `models`. Scores run from 0 to 1. The example above acts on "Timing" with confidence 0.70. If a file is not valid, the page explains why and keeps the data it already had.

For an imported file, the best single model is the one with the smallest area under its line in that same file. That favours the single model a little. The built-in comparison does not have this problem, because its best model was chosen on training questions.

## Measures

- **Coverage:** handled questions divided by all questions.
- **Selective accuracy:** right answers divided by handled questions. With nothing handled there is no accuracy, and the command-line check fails.
- **Area under the risk-coverage line:** the mean error rate over every workload from 1 question up. The Python analysis stops at the largest workload that all methods can reach, because the committee has no answer when all three models differ.
- **Intervals:** exact binomial (Clopper-Pearson) for one method. A paired bootstrap for the gap between two methods, because both answer the same questions.
- **Calibration error:** ten equal-width confidence bins, weighted by the number of answers.

Equal scores keep their file order. A file with many equal scores can therefore place the mistakes inside a tied group by chance.

## Split hygiene

Training questions that match a test question are dropped, after letter case, spacing and punctuation are ignored. One question was removed. The check does not find paraphrases.

## Reproducibility

- Package versions and the dataset fingerprint are pinned. Random steps use a fixed seed.
- `analyze.py` stops if `src/run.json` does not match freshly trained models.
- CI retrains the models and compares every published number, with a tolerance of 0.002 for small differences between machines.
