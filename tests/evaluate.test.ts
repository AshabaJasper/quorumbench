import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decide, evaluate, parseRun } from "../src/evaluate.ts";
const run = parseRun(readFileSync("src/run.json", "utf8"));
const policy = { threshold: 0.5, unanimous: false };
const votes = [
  { label: "A", score: 0.9 },
  { label: "B", score: 0.8 },
  { label: "A", score: 0.1 },
];
test("strict majority uses only supporting scores and includes threshold", () =>
  assert.deepEqual(decide(votes, policy), {
    majority: "A",
    prediction: "A",
    confidence: 0.5,
    reason: null,
  }));
test("tie is deferred, even with a confident first voter", () =>
  assert.equal(decide(votes.slice(0, 2), policy).prediction, null));
test("a 2-1 vote under unanimity is named for what it is, not as a missing majority", () => {
  const strict = decide(votes, { ...policy, unanimous: true });
  assert.equal(strict.reason, "Not all agree");
  assert.equal(strict.majority, "A");
  assert.equal(strict.prediction, null);
  const split = ["A", "B", "C"].map((label) => ({ label, score: 0.9 }));
  for (const unanimous of [true, false])
    assert.equal(decide(split, { ...policy, unanimous }).reason, "No majority");
});
test("empty accepted set has undefined accuracy", () =>
  assert.equal(evaluate(run, { ...policy, threshold: 1 }).accuracy, null));
test("stricter policy cannot increase coverage", () => {
  const r = evaluate(run, policy);
  assert.ok(
    evaluate(run, { ...policy, threshold: 0.7 }).coverage <= r.coverage,
  );
  assert.equal(
    r.matrix.flat().reduce((a, b) => a + b),
    r.accepted,
  );
  assert.equal(r.accepted + r.review, 240);
});
test("duplicate IDs and out-of-range probabilities fail closed", () => {
  const sample = run.cases[0];
  assert.throws(() =>
    parseRun(JSON.stringify({ ...run, cases: [sample, sample] })),
  );
  const copy = structuredClone(run);
  copy.cases[1].votes[0].score = 2;
  assert.throws(() => parseRun(JSON.stringify(copy)));
});

test("a decimal mean on the inclusive boundary is accepted", () => {
  const pair = [
    { label: "A", score: 0.6 },
    { label: "A", score: 0.3 },
  ];
  assert.equal(decide(pair, { ...policy, threshold: 0.45 }).reason, null);
  assert.equal(
    decide(pair, { ...policy, threshold: 0.450001 }).reason,
    "Low confidence",
  );
});

test("documented operating points preserve their denominators", () => {
  for (const [threshold, accepted, correct] of [
    [0, 235, 215],
    [0.5, 220, 211],
    [0.7, 179, 177],
    [0.9, 78, 78],
  ]) {
    const metrics = evaluate(run, { ...policy, threshold });
    assert.deepEqual([metrics.accepted, metrics.correct], [accepted, correct]);
  }
});
