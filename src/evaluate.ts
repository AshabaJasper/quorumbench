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
export type Reason = "No majority" | "Not all agree" | "Low confidence";
export type Status = "Right" | "Wrong" | "Person";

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
  let run;
  try {
    run = JSON.parse(raw);
  } catch {
    throw Error("That file is not valid JSON.");
  }
  if (!names(run?.labels, 2, 12) || !names(run.models, 2, 7))
    throw Error("The file needs 2 to 12 different labels and 2 to 7 different model names.");
  // The page draws the vote itself under this name.
  if (run.models.includes("Committee"))
    throw Error('"Committee" is a reserved name. Rename that model.');
  if (
    !Array.isArray(run.cases) ||
    !run.cases.length ||
    run.cases.length > 10000
  )
    throw Error("The file needs between 1 and 10,000 cases.");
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
        "Case " +
          (i + 1) +
          " is not valid. Check that its id is unique, its labels are in the list, it has one vote per model and every score is between 0 and 1.",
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
  const majority = scores.length > votes.length / 2;
  const agreement =
    majority && (!policy.unanimous || scores.length === votes.length);
  const confidence = scores.reduce((sum, s) => sum + s, 0) / scores.length;
  // Bound rounding error from averaging up to seven decimal scores at the cutoff.
  const tolerance =
    Number.EPSILON * scores.length * Math.max(policy.threshold, confidence);
  const reason: Reason | null = !majority
    ? "No majority"
    : !agreement
      ? "Not all agree"
      : policy.threshold - confidence > tolerance
        ? "Low confidence"
        : null;
  return {
    // What most models said, even when the policy does not accept it.
    majority: majority ? winner : null,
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
      status: (d.reason
        ? "Person"
        : d.prediction === c.gold
          ? "Right"
          : "Wrong") as Status,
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
