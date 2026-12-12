export interface Vote {
  label: string;
  score: number;
}
export interface Sample {
  id: string;
  text: string;
  gold: string;
  votes: Vote[];
}
export interface Run {
  labels: string[];
  models: string[];
  cases: Sample[];
}
export interface Policy {
  unanimous: boolean;
  threshold: number;
}

function names(value: unknown, min: number, max: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length >= min &&
    value.length <= max &&
    new Set(value).size === value.length &&
    value.every((s) => typeof s === "string" && s.trim() && s.length <= 32)
  );
}
export function parseRun(raw: string): Run {
  const run = JSON.parse(raw);
  if (!names(run?.labels, 2, 12) || !names(run.models, 2, 7))
    throw Error("Expected 2–12 unique labels and 2–7 unique model names.");
  if (
    !Array.isArray(run.cases) ||
    !run.cases.length ||
    run.cases.length > 10000
  )
    throw Error("Supply 1–10,000 cases.");
  const ids = new Set();
  for (const [i, c] of run.cases.entries()) {
    if (
      typeof c?.id !== "string" ||
      !c.id.trim() ||
      ids.has(c.id) ||
      c.id.length > 80 ||
      typeof c.text !== "string" ||
      c.text.length > 4000 ||
      !run.labels.includes(c.gold) ||
      !Array.isArray(c.votes) ||
      c.votes.length !== run.models.length ||
      !c.votes.every(
        (v: Vote) =>
          run.labels.includes(v?.label) &&
          Number.isFinite(v.score) &&
          v.score >= 0 &&
          v.score <= 1,
      )
    ) {
      throw Error(
        "Invalid or duplicate case at row " +
          (i + 1) +
          ". Check labels, IDs, scores and vote count.",
      );
    }
    ids.add(c.id);
  }
  return run;
}

// Arbitration intentionally has no access to the reference label.
export function decide(votes: Vote[], policy: Policy) {
  const groups = new Map<string, number[]>();
  for (const { label, score } of votes)
    groups.set(label, [...(groups.get(label) ?? []), score]);
  const [winner, scores] = [...groups].sort(
    (a, b) => b[1].length - a[1].length,
  )[0];
  const agreement = policy.unanimous
    ? scores.length === votes.length
    : scores.length > votes.length / 2;
  const confidence = scores.reduce((sum, s) => sum + s, 0) / scores.length;
  // Bound rounding error from averaging up to seven decimal scores at the cutoff.
  const tolerance =
    Number.EPSILON * scores.length * Math.max(policy.threshold, confidence);
  const reason = !agreement
    ? "Split vote"
    : policy.threshold - confidence > tolerance
      ? "Low score"
      : null;
  return {
    prediction: agreement ? winner : null,
    confidence: agreement ? confidence : null,
    reason,
  };
}

export function evaluate(run: Run, policy: Policy) {
  const matrix = run.labels.map(() => run.labels.map(() => 0));
  let correct = 0,
    accepted = 0;
  const results = run.cases.map((c) => {
    const d = decide(c.votes, policy);
    if (!d.reason && d.prediction !== null) {
      accepted++;
      if (d.prediction === c.gold) correct++;
      matrix[run.labels.indexOf(c.gold)][run.labels.indexOf(d.prediction)]++;
    }
    return {
      ...c,
      ...d,
      status: d.reason
        ? "Review"
        : d.prediction === c.gold
          ? "Correct"
          : "Error",
    };
  });
  const baselines = run.models.map((name, i) => ({
    name,
    accuracy:
      run.cases.filter((c) => c.votes[i].label === c.gold).length /
      run.cases.length,
  }));
  return {
    results,
    matrix,
    baselines,
    accepted,
    correct,
    coverage: accepted / results.length,
    accuracy: accepted ? correct / accepted : null,
    review: results.length - accepted,
  };
}
