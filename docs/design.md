# Evaluation design

```mermaid
flowchart LR
  A[Training CSV] --> B[Three vectorizers and models]
  B --> C[Predictions on test text]
  C --> D[Vote and threshold]
  D --> E[Routed]
  D --> F[Review]
  E --> G[Score against labels]
  F --> H[Coverage]
```

## Bring a run

The browser accepts JSON up to 5 MB. Each case needs a unique string ID, text, a reference label and one vote per model in array order. Scores are finite numbers in the closed interval from zero to one. Use the same decision scale across voters whenever possible. Remove identifying details first.

```json
{
  "models": ["word", "char", "judge"],
  "labels": ["Timing", "Missing"],
  "cases": [{
    "id": "demo-1",
    "text": "When should it arrive?",
    "gold": "Timing",
    "votes": [
      {"label":"Timing","score":0.8},
      {"label":"Timing","score":0.6},
      {"label":"Missing","score":0.9}
    ]
  }]
}
```

A strict majority means more than half the votes. This example routes to Timing at a score of 0.70. Unanimity sends it to review. A tie has no winner, even if one voter is very confident. A threshold equal to the score is accepted.

## Split hygiene

The training pipeline builds an exclusion set from normalized test **text** only. Unicode NFKC normalization, case folding and word tokenization make trivial punctuation or spacing differences equivalent. This removes a known cross-split repeat while leaving the test distribution fixed. The check does not detect paraphrases. The repository also tests the documented cutoff counts and checks both accuracy and coverage in CI.

## Metric boundaries

- Coverage divides accepted cases by all cases.
- Routed accuracy divides correct accepted predictions by accepted cases. With no accepted cases, the UI displays a dash and the CLI fails the gate.
- Each heatmap row is a reference intent. Each column is the chosen output. Counts exclude reviews, and colour intensity is relative to the largest count in each row.
- Single-model results use the entire test set. Their denominator differs from the selective router.

## Extending the benchmark

Freeze a policy on a separate validation split before claiming a held-out result. Repeated exploration on the test set makes the dashboard descriptive. For a larger evaluation, group paraphrases before splitting and calibrate each model independently. To compare LLMs, record the model version and prompt revision in the model names. Do not treat self-reported confidence as a calibrated probability.
