import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { evaluate, parseRun } from "../src/evaluate.ts";
import {
  COMMITTEE,
  area,
  errorsByCoverage,
  exactInterval,
  methods,
} from "../src/curves.ts";
import { belowCutoff } from "../src/names.ts";
const run = parseRun(readFileSync("src/run.json", "utf8"));
const study = JSON.parse(readFileSync("src/analysis.json", "utf8"));
const near = (a: number, b: number, gap = 1e-4) =>
  assert.ok(Math.abs(a - b) <= gap, `${a} is not close to ${b}`);

test("errors are counted from the most confident answer down", () =>
  assert.deepEqual(
    errorsByCoverage([
      { confidence: 0.2, correct: false },
      { confidence: 0.9, correct: true },
      { confidence: null, correct: false },
      { confidence: 0.6, correct: false },
    ]),
    [0, 1, 2],
  ));

test("the browser and the Python analysis draw the same curves", () => {
  for (const { id, errors } of methods(run, false))
    assert.deepEqual(errors, study.curves[id], id);
});

test("the headline comparison matches the committee's default setting", () => {
  const { kept, single, methods: rows } = study.test;
  const now = evaluate(run, { unanimous: false, threshold: 0.5 });
  assert.equal(now.accepted, kept);
  assert.equal(now.correct, rows[COMMITTEE].right);
  const lines = methods(run, false);
  const alone = lines.find((m) => m.id === single)!;
  assert.equal(kept - alone.errors[kept - 1], rows[single].right);
  // The page says the committee does not beat the best single model.
  assert.ok(rows[COMMITTEE].right <= rows[single].right);
});

test("any cutoff keeps exactly the first k answers of the committee curve", () => {
  for (const unanimous of [false, true]) {
    const [{ errors }] = methods(run, unanimous);
    for (let step = 0; step <= 100; step++) {
      const r = evaluate(run, { unanimous, threshold: step / 100 });
      assert.equal(r.accepted - r.correct, errors[r.accepted - 1] ?? 0);
    }
  }
});

test("exact intervals agree with SciPy and stay inside 0 to 1", () => {
  for (const row of Object.values<any>(study.test.methods)) {
    const [low, high] = exactInterval(row.right, study.test.kept);
    near(low, row.interval[0]);
    near(high, row.interval[1]);
  }
  assert.equal(exactInterval(78, 78)[1], 1);
  near(exactInterval(78, 78)[0], 0.9538);
  assert.equal(exactInterval(0, 5)[0], 0);
  const large = exactInterval(9000, 10000);
  assert.ok(large[0] > 0.89 && large[1] < 0.91);
});

test("a question below the cutoff never shows a number that reaches it", () => {
  const sample = parseRun(readFileSync("src/sample-run.json", "utf8"));
  for (const file of [run, sample])
    for (const unanimous of [false, true])
      for (let step = 1; step <= 100; step++)
        for (const r of evaluate(file, { unanimous, threshold: step / 100 }).results)
          if (r.reason === "Low confidence")
            assert.ok(+belowCutoff(r.confidence!) < step / 100, `${r.id} at ${step}`);
});

test("an exact two-decimal mean is not shown one hundredth low", () => {
  assert.equal(belowCutoff((0.94 + 0.9 + 0.86) / 3), "0.90");
  assert.equal(belowCutoff(0.57), "0.57");
  assert.equal(belowCutoff(0.4988), "0.49");
});

test("an imported model cannot take the committee's name", () =>
  assert.throws(
    () => parseRun(JSON.stringify({ ...run, models: ["Committee", "B", "C"] })),
    /reserved/,
  ));

test("area is the mean error rate", () => near(area([0, 1]), 0.25));

test("the downloadable sample file passes the importer", () => {
  const sample = parseRun(readFileSync("src/sample-run.json", "utf8"));
  assert.equal(sample.cases.length, 12);
});

test("the README results table matches the analysis", () => {
  const readme = readFileSync("README.md", "utf8");
  const names: Record<string, string> = {
    "Word LR": "Word patterns",
    "Char LR": "Letter patterns",
    Bayes: "Word counts (Naive Bayes)",
    [COMMITTEE]: "Committee of three",
    "Averaged probabilities": "Average of the three probabilities",
  };
  const share = (x: number) => (x * 100).toFixed(1) + "%";
  for (const [id, row] of Object.entries<any>(study.test.methods)) {
    const wrong = study.test.kept - row.right;
    // From the counts, not from the saved interval: that is already rounded to four decimals,
    // and rounding it a second time can move the last digit (0.895533 -> 0.8955 -> 89.5%).
    const [low, high] = exactInterval(row.right, study.test.kept);
    const line = `| ${names[id]} | ${row.right} | ${wrong} | ${share(row.right / study.test.kept)} | ${share(low)} to ${share(high)} |`;
    assert.ok(readme.includes(line), "README.md should contain: " + line);
  }
});
