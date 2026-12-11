import { readFileSync } from "node:fs";
import { evaluate, parseRun } from "../src/evaluate.ts";
const [
  file = "src/run.json",
  cutoff = "0.50",
  required = "0.90",
  minimum = "0.65",
] = process.argv.slice(2);
const [threshold, minAccuracy, minCoverage] = [cutoff, required, minimum].map(
  Number,
);
if (
  ![threshold, minAccuracy, minCoverage].every(
    (n) => Number.isFinite(n) && n >= 0 && n <= 1,
  )
)
  throw Error("Thresholds must be between 0 and 1");
const { coverage, accuracy, review, baselines, accepted, correct } = evaluate(
  parseRun(readFileSync(file, "utf8")),
  { unanimous: false, threshold },
);
console.log(
  JSON.stringify(
    { accepted, correct, coverage, accuracy, review, baselines },
    null,
    2,
  ),
);
if (accuracy === null || accuracy < minAccuracy || coverage < minCoverage)
  process.exitCode = 1;
