import { Download, RotateCcw, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Cases, type Filter } from "./Cases";
import { Chart } from "./Chart";
import { COMMITTEE, area, exactInterval, methods } from "./curves";
import { evaluate, parseRun, type Policy, type Run } from "./evaluate";
import { Grid, type Cell } from "./Grid";
import { count, inWords, nameOf, percent } from "./names";
import study from "./analysis.json";
import builtIn from "./run.json";
import example from "./sample-run.json";

const START: Policy = { threshold: study.settings.defaultCutoff, unanimous: false };
const HIGHER = 0.7;
const EXAMPLE_FILE =
  "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(example, null, 2));

function goTo(id: string) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Wait for React to draw the new state, so the target has its final position.
  requestAnimationFrame(() => {
    const target = document.getElementById(id);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  });
}

const wrongIn = (r: { accepted: number; correct: number }) => r.accepted - r.correct;
const usual = evaluate(builtIn, START);
const stricter = evaluate(builtIn, { ...START, threshold: HIGHER });
const allAgree = evaluate(builtIn, { ...START, unanimous: true });
const PENDING: Cell = [builtIn.labels.indexOf("Pending"), builtIn.labels.indexOf("Missing")];
const mixUps = usual.matrix[PENDING[0]][PENDING[1]];

function useTool() {
  const [run, setRun] = useState<Run>(builtIn);
  const [policy, setPolicy] = useState(START);
  const [cell, setCell] = useState<Cell | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  const [step, setStep] = useState(0);
  function show(next: { run?: Run; policy?: Policy; cell?: Cell | null; step?: number }) {
    setRun(next.run ?? run);
    setPolicy(next.policy ?? START);
    setCell(next.cell ?? null);
    setFilter("All");
    setStep(next.step ?? 0);
  }
  return {
    run,
    policy,
    cell,
    filter,
    step,
    show,
    change(part: Partial<Policy>) {
      setPolicy({ ...policy, ...part });
      setStep(0);
    },
    pick(next: Cell | null, list: Filter = "All") {
      setCell(next);
      setFilter(list);
      setStep(0);
    },
  };
}
const everyone = (voters: number) => (voters === 2 ? "Both" : "All " + inWords(voters));
type ToolState = ReturnType<typeof useTool>;

function Steps({ tool }: { tool: ToolState }) {
  const steps = [
    {
      act: "Find a repeated mistake",
      notice: `${count(mixUps, "question")} about a pending transfer ${
        mixUps === 1 ? "was" : "were"
      } filed as missing money. Read them and see which models were fooled.`,
      go: () => {
        tool.show({ run: builtIn, cell: PENDING, step: 1 });
        goTo("cases");
      },
    },
    {
      act: "Ask for more confidence",
      notice: `Raising the bar from ${START.threshold.toFixed(2)} to ${HIGHER.toFixed(2)} cuts mistakes from ${wrongIn(
        usual,
      )} to ${wrongIn(stricter)}, but the pile for a person grows from ${usual.review} to ${stricter.review}.`,
      go: () => {
        tool.show({ run: builtIn, policy: { ...START, threshold: HIGHER }, step: 2 });
        goTo("chart");
      },
    },
    {
      act: "Make all three agree",
      notice: `Mistakes fall from ${wrongIn(usual)} to ${wrongIn(allAgree)} and ${
        allAgree.review
      } questions go to a person. Compare it with one model at that same workload.`,
      go: () => {
        tool.show({ run: builtIn, policy: { ...START, unanimous: true }, step: 3 });
        goTo("chart");
      },
    },
  ];
  return (
    <section aria-labelledby="try">
      <h2 id="try">Try it</h2>
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={s.act}>
            <button onClick={s.go} aria-pressed={tool.step === i + 1}>
              <span className="number">{i + 1}</span>
              {s.act}
            </button>
            <p>{s.notice}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Controls({
  tool,
  result,
}: {
  tool: ToolState;
  result: ReturnType<typeof evaluate>;
}) {
  const { policy, run } = tool;
  const { accepted, correct, review, accuracy } = result;
  // Everything "Back to the start" resets, so the button is live whenever one of them has moved.
  const changed =
    run !== builtIn ||
    policy.unanimous ||
    policy.threshold !== START.threshold ||
    tool.cell !== null ||
    tool.filter !== "All" ||
    tool.step !== 0;
  const range = accepted ? exactInterval(correct, accepted) : null;
  return (
    <div className="controls">
      <h3>The rules</h3>
      <label htmlFor="cutoff">
        Confidence needed to act <output htmlFor="cutoff">{policy.threshold.toFixed(2)}</output>
      </label>
      <input
        id="cutoff"
        type="range"
        min="0"
        max="1"
        step="0.01"
        value={policy.threshold}
        aria-describedby="cutoff-help"
        onChange={(e) => tool.change({ threshold: +e.target.value })}
      />
      <p className="small" id="cutoff-help">
        0 acts on every majority, 1 almost never.
      </p>
      <label className="check">
        <input
          type="checkbox"
          checked={policy.unanimous}
          onChange={(e) => tool.change({ unanimous: e.target.checked })}
        />
        {everyone(run.models.length)} must agree
      </label>
      <h3>What the committee does</h3>
      <dl className="outcomes">
        <div>
          <dt>Handled automatically</dt>
          <dd>
            {accepted} <span>of {run.cases.length}</span>
          </dd>
        </div>
        <div>
          <dt>Right when it acts</dt>
          <dd>{accuracy === null ? "None yet" : percent(accuracy)}</dd>
          {range && (
            <dd className="small">
              95% interval: {percent(range[0])} to {percent(range[1])}
            </dd>
          )}
        </div>
        <div>
          <dt>Wrong when it acts</dt>
          <dd>{accepted - correct}</dd>
        </div>
        <div>
          <dt>Sent to a person</dt>
          <dd>{review}</dd>
        </div>
      </dl>
      <p className="hidden" role="status">
        {accepted} handled, {accepted - correct} wrong, {review} sent to a person.
      </p>
      <button disabled={!changed} onClick={() => tool.show({ run: builtIn })}>
        <RotateCcw size={16} aria-hidden="true" /> Back to the start
      </button>
    </div>
  );
}

function OwnFile({ tool }: { tool: ToolState }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState("");
  async function open(file: File) {
    setError("");
    setLoaded("");
    try {
      if (file.size > 5_000_000) throw Error("The file is larger than 5 MB.");
      const run = parseRun(await file.text());
      tool.show({ run, policy: tool.policy });
      setLoaded(`${file.name}: ${count(run.cases.length, "question")} loaded.`);
    } catch (e) {
      setError(
        (e instanceof Error ? e.message : "The file could not be read.") +
          " Nothing was changed. Fix the file, or start from the sample.",
      );
    }
  }
  return (
    <section className="block" aria-labelledby="own">
      <h3 id="own">Use your own predictions</h3>
      <p>
        Open a JSON file of saved answers from 2 to 7 models. It stays in your browser. Nothing
        is uploaded.
      </p>
      <ul className="plain">
        <li>
          <code>labels</code>: the possible topics, for example <code>["Delivery", "Returns"]</code>
        </li>
        <li>
          <code>models</code>: the model names, in voting order
        </li>
        <li>
          <code>cases</code>: one entry per question, with an <code>id</code>, the{" "}
          <code>text</code>, the true topic as <code>gold</code>, and one <code>label</code> and{" "}
          <code>score</code> (0 to 1) per model under <code>votes</code>
        </li>
      </ul>
      <div className="actions">
        <input
          ref={input}
          hidden
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void open(file);
            e.target.value = "";
          }}
        />
        <button aria-describedby="file-result" onClick={() => input.current?.click()}>
          <Upload size={16} aria-hidden="true" /> Open a file
        </button>
        <a className="button" href={EXAMPLE_FILE} download="quorumbench-sample.json">
          <Download size={16} aria-hidden="true" /> Download sample file
        </a>
      </div>
      <div id="file-result">
        <p role="alert" className={error && "error"}>
          {error}
        </p>
        {/* The message goes when the visitor returns to the built-in data. */}
        <p role="status">{tool.run === builtIn ? "" : loaded}</p>
      </div>
      <p className="small">
        The sample has {count(example.cases.length, "invented question")} about online orders. It
        only shows the format.
      </p>
    </section>
  );
}

function Terms() {
  return (
    <details id="terms" className="terms">
      <summary id="terms-toggle">Terms and topic names</summary>
      <dl>
        <dt>Handled automatically (coverage)</dt>
        <dd>The share of questions the system acts on without a person.</dd>
        <dt>Right when it acts (selective accuracy)</dt>
        <dd>Right answers divided by handled questions. Questions sent to a person do not count.</dd>
        <dt>Confidence (score)</dt>
        <dd>
          How sure a model says it is, from 0 to 1. For the committee it is the average over the
          models that voted for the winner. It is not a true probability until it is calibrated.
        </dd>
        <dt>Confidence needed to act (cutoff or threshold)</dt>
        <dd>Answers below this number go to a person.</dd>
        <dt>Calibrated</dt>
        <dd>Of all answers given with confidence 0.80, about 80% are right.</dd>
        <dt>95% interval</dt>
        <dd>
          The range of true rates that fit the result reasonably well. A small test gives a wide
          range.
        </dd>
        <dt>Word patterns (Word LR)</dt>
        <dd>
          Looks at single words and pairs of words. Technical name: word 1-2-gram TF-IDF with
          logistic regression.
        </dd>
        <dt>Letter patterns (Char LR)</dt>
        <dd>
          Looks at fragments of 3 to 5 letters, so a small spelling change matters less. Technical name: character
          3-5-gram TF-IDF with logistic regression.
        </dd>
        <dt>Word counts (Naive Bayes)</dt>
        <dd>
          Asks which topic makes these words most likely. Technical name: TF-IDF with Complement
          Naive Bayes.
        </dd>
        <dt>Topic names</dt>
        <dd>
          Pending: the transfer still shows as pending. Failed: it did not go through. Declined: it
          was refused. Missing: the recipient has not received it. Timing: how long it takes.
          Cancel: the customer wants to stop it.
        </dd>
      </dl>
    </details>
  );
}

export function Tool() {
  const tool = useTool();
  const { run, policy, cell, filter } = tool;
  const name = run === builtIn ? nameOf : (id: string) => id;
  const result = useMemo(() => evaluate(run, policy), [run, policy]);
  const lines = useMemo(() => methods(run, policy.unanimous), [run, policy.unanimous]);
  // Built-in data: the best single model was chosen on training questions.
  // Imported data has no training questions, so the smallest area in the file wins.
  const rival =
    run === builtIn
      ? study.test.single
      : lines
          .filter((m) => m.id !== COMMITTEE)
          .reduce((best, m) => (area(m.errors) < area(best.errors) ? m : best)).id;
  function openTerms() {
    (document.getElementById("terms") as HTMLDetailsElement).open = true;
    // Focus goes to the toggle itself. A tabindex on the details element takes the toggle out of the Tab order.
    goTo("terms-toggle");
  }
  return (
    <>
      <Steps tool={tool} />
      <section aria-labelledby="tool">
        <h2 id="tool">Set the rules yourself</h2>
        <p>
          {run === builtIn
            ? `${count(run.cases.length, "real bank question")}, each with three saved votes.`
            : `Your file: ${count(run.cases.length, "question")}, ${count(run.models.length, "model")}.`}{" "}
          Everything below follows the two controls.{" "}
          <button className="link" onClick={openTerms}>
            What do the words mean?
          </button>
        </p>
        <div className="tool">
          <Controls tool={tool} result={result} />
          <div className="results">
            <section className="block" id="chart" tabIndex={-1} aria-labelledby="chart-title">
              <h3 id="chart-title">Mistakes grow as more is automated</h3>
              <p>
                Height is the share of handled questions that went wrong, so lower is better. Point
                at the chart to compare the methods at any workload.
              </p>
              <Chart lines={lines} rival={rival} total={run.cases.length} kept={result.accepted} name={name} />
              {run !== builtIn && (
                <p className="small">
                  {name(rival)} is the strongest single model in this file, judged on the file
                  itself.
                </p>
              )}
            </section>
            <section className="block" aria-labelledby="grid-title">
              <h3 id="grid-title">Which topics get mixed up</h3>
              <p>
                Rows are the true topic. Columns are what the committee decided. Pick a cell to read
                those questions.
              </p>
              <Grid
                labels={run.labels}
                matrix={result.matrix}
                cell={cell}
                onPick={(next) => {
                  tool.pick(next);
                  goTo("cases");
                }}
              />
            </section>
            <section className="block" id="cases" tabIndex={-1} aria-labelledby="cases-title">
              <h3 id="cases-title">Read the questions</h3>
              <Cases
                run={run}
                results={result.results}
                cell={cell}
                filter={filter}
                name={name}
                onFilter={(f) => tool.pick(null, f)}
              />
            </section>
            <OwnFile tool={tool} />
            <Terms />
          </div>
        </div>
      </section>
    </>
  );
}
