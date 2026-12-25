import { decide, type Policy, type Run } from "./evaluate.ts";

/** One line on the chart: a single model, or the committee. */
export interface Method {
  id: string;
  /** errors[k - 1] = mistakes made when only the k most confident answers are kept. */
  errors: number[];
}
export const COMMITTEE = "Committee";

/** Same rule as errors_by_coverage() in pipeline/analyze.py. Ties keep file order. */
export function errorsByCoverage(
  answers: { confidence: number | null; correct: boolean }[],
) {
  let wrong = 0;
  return answers
    .filter((a) => a.confidence !== null)
    .sort((a, b) => b.confidence! - a.confidence!)
    .map((a) => (wrong += a.correct ? 0 : 1));
}

export function methods(run: Run, unanimous: boolean): Method[] {
  const everything: Policy = { unanimous, threshold: 0 };
  return [
    {
      id: COMMITTEE,
      errors: errorsByCoverage(
        run.cases.map((c) => {
          const { prediction, confidence } = decide(c.votes, everything);
          return { confidence, correct: prediction === c.gold };
        }),
      ),
    },
    ...run.models.map((id, i) => ({
      id,
      errors: errorsByCoverage(
        run.cases.map((c) => ({
          confidence: c.votes[i].score,
          correct: c.votes[i].label === c.gold,
        })),
      ),
    })),
  ];
}

/** Mean error rate over every coverage. Lower is better. */
export const area = (errors: number[]) =>
  errors.reduce((sum, wrong, i) => sum + wrong / (i + 1), 0) / errors.length;

function logChoose(n: number) {
  const logs = [0];
  for (let i = 1; i <= n; i++) logs.push(logs[i - 1] + Math.log(i));
  return (k: number) => logs[n] - logs[k] - logs[n - k];
}

/** Exact (Clopper-Pearson) 95% interval for `right` successes out of `total`. */
export function exactInterval(right: number, total: number): [number, number] {
  const choose = logChoose(total);
  // Chance of `from` to `to` successes when the true rate is p.
  const chance = (from: number, to: number, p: number) => {
    let sum = 0;
    for (let k = from; k <= to; k++)
      sum += Math.exp(
        choose(k) + k * Math.log(p) + (total - k) * Math.log(1 - p),
      );
    return sum;
  };
  const solve = (tooLow: (p: number) => boolean) => {
    let low = 0,
      high = 1;
    for (let i = 0; i < 40; i++) {
      const middle = (low + high) / 2;
      if (tooLow(middle)) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  };
  return [
    right === 0 ? 0 : solve((p) => chance(right, total, p) < 0.025),
    right === total ? 1 : solve((p) => chance(0, right, p) > 0.025),
  ];
}
