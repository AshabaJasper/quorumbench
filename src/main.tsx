import { useState, useRef, useMemo, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { Layers, Upload, ChevronDown } from "lucide-react";
import { Frame, Stats, pct } from "./ui";
import { evaluate, parseRun, type Run } from "./evaluate";
import sample from "./run.json";
import "./bench.css";

function App() {
  const [run, setRun] = useState<Run>(sample);
  const [threshold, cut] = useState(0.5),
    [unanimous, strict] = useState(false);
  const [error, fail] = useState(""),
    [status, filter] = useState("All"),
    [cell, focus] = useState<number[] | null>(null);
  const [open, expand] = useState(""),
    [limit, show] = useState(10);
  const file = useRef<HTMLInputElement>(null);
  const data = useMemo(
    () => evaluate(run, { threshold, unanimous }),
    [run, threshold, unanimous],
  );
  const { labels } = run;
  function reset() {
    focus(null);
    filter("All");
    show(10);
    expand("");
  }
  async function load(f: File) {
    try {
      if (f.size > 5000000) throw Error("Use a JSON run smaller than 5 MB.");
      setRun(parseRun(await f.text()));
      fail("");
      reset();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not open run.");
    }
  }
  const visible = data.results
    .filter((r) =>
      cell
        ? r.status !== "Review" &&
          r.gold === labels[cell[0]] &&
          r.prediction === labels[cell[1]]
        : status === "All" || status === r.status,
    )
    .sort(
      (a, b) =>
        ["Error", "Review", "Correct"].indexOf(a.status) -
        ["Error", "Review", "Correct"].indexOf(b.status),
    );
  return (
    <Frame
      icon={<Layers size={26} strokeWidth={3} />}
      source={
        run === sample ? (
          <a href="https://huggingface.co/datasets/PolyAI/banking77">
            PolyAI BANKING77 · Six transfer intents · CC BY 4.0
          </a>
        ) : (
          "Imported run · Processed locally"
        )
      }
    >
      <div className="title">
        <h1>Routing evaluation</h1>
        <div className="row">
          {run !== sample && (
            <button
              onClick={() => {
                setRun(sample);
                cut(0.5);
                strict(false);
                reset();
                fail("");
              }}
            >
              Reset
            </button>
          )}
          <input
            hidden
            ref={file}
            type="file"
            accept=".json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void load(f);
              e.target.value = "";
            }}
          />
          <button className="primary" onClick={() => file.current?.click()}>
            <Upload size={17} />
            Import run
          </button>
        </div>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <Stats
        values={[
          ["Coverage", pct(data.coverage)],
          ["Routed accuracy", pct(data.accuracy ?? NaN)],
          ["For review", data.review + " / " + run.cases.length],
        ]}
      />
      <p className="audit" aria-live="polite">
        <strong>{data.correct} correct</strong> and{" "}
        <strong>{data.accepted - data.correct} incorrect</strong> across{" "}
        {data.accepted} routed cases. {data.review} require human review.
      </p>
      <div className="workspace">
        <section className="scroll">
          <table className="matrix">
            <caption>
              Actual intent ↓ &nbsp; · &nbsp; Predicted intent → &nbsp; · &nbsp;
              Routed cases
            </caption>
            <thead>
              <tr>
                <th>Intent</th>
                {labels.map((l) => (
                  <th key={l}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.matrix.map((row, i) => (
                <tr key={i}>
                  <th>{labels[i]}</th>
                  {row.map((n, j) => {
                    const q = n / Math.max(1, ...row);
                    return (
                      <td key={j}>
                        <button
                          disabled={!n}
                          aria-label={labels[i] + " to " + labels[j] + ", " + n}
                          aria-pressed={cell?.[0] === i && cell[1] === j}
                          style={{
                            background:
                              "rgba(84,26,215," +
                              (0.066 + 0.92 * Math.sqrt(q)) +
                              ")",
                            color: q > 0.35 ? "white" : "#220859",
                          }}
                          onClick={() => {
                            reset();
                            focus([i, j]);
                          }}
                        >
                          {n}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <aside>
          <h2>Policy</h2>
          <div className="row between">
            <label htmlFor="vote">Require unanimity</label>
            <button
              id="vote"
              role="switch"
              aria-checked={unanimous}
              onClick={() => strict(!unanimous)}
            >
              <span />
            </button>
          </div>
          <label htmlFor="score" className="row between">
            Minimum score <b>{threshold.toFixed(2)}</b>
          </label>
          <input
            id="score"
            type="range"
            min="0"
            max="1"
            step=".01"
            value={threshold}
            onChange={(e) => cut(+e.target.value)}
          />
          <p className="note">
            {unanimous
              ? "All votes must agree."
              : "A strict majority must agree."}{" "}
            Score averages the winning votes.
          </p>
          <h3>Single models · all cases</h3>
          {data.baselines.map((b) => (
            <div
              className={
                b.accuracy ===
                Math.max(...data.baselines.map((x) => x.accuracy))
                  ? "model best"
                  : "model"
              }
              key={b.name}
            >
              <span>{b.name}</span>
              <div>
                <i style={{ width: pct(b.accuracy) }} />
              </div>
              {pct(b.accuracy)}
            </div>
          ))}
        </aside>
      </div>
      <details className="analysis">
        <summary>
          Compare thresholds with {unanimous ? "unanimous" : "majority"} voting
        </summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {["Cutoff", "Routed", "Errors", "Review", "Accuracy"].map(
                  (h) => (
                    <th key={h}>{h}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {[0, 0.5, 0.7, 0.9].map((value) => {
                const result = evaluate(run, { threshold: value, unanimous });
                return (
                  <tr key={value}>
                    <td>
                      <button
                        onClick={() => cut(value)}
                        aria-pressed={value === threshold}
                      >
                        {value.toFixed(2)}
                      </button>
                    </td>
                    <td>{result.accepted}</td>
                    <td>{result.accepted - result.correct}</td>
                    <td>{result.review}</td>
                    <td>{pct(result.accuracy ?? NaN)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="note">
          Choose a cutoff to apply it. Accuracy excludes deferred questions. The
          scores are uncalibrated.
        </p>
      </details>
      <section>
        <div className="row between wrap">
          <h2>
            Inspect cases <small>({visible.length})</small>
          </h2>
          {cell ? (
            <button onClick={reset}>
              {labels[cell[0]]} → {labels[cell[1]]} &nbsp; ×
            </button>
          ) : (
            <select
              aria-label="Case status"
              value={status}
              onChange={(e) => {
                reset();
                filter(e.target.value);
              }}
            >
              {["All", "Error", "Review", "Correct"].map((s) => (
                <option key={s} value={s}>
                  {s === "All" ? "All cases" : s}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {["Case ID", "Intent", "Prediction", "Score", "Status"].map(
                  (k) => (
                    <th key={k}>{k}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {visible.slice(0, limit).map((c) => (
                <Fragment key={c.id}>
                  <tr
                    className="case"
                    onClick={() => expand(open === c.id ? "" : c.id)}
                  >
                    <td>
                      <button aria-expanded={open === c.id}>
                        <ChevronDown size={13} />
                        {c.id}
                      </button>
                    </td>
                    <td>{c.gold}</td>
                    <td>{c.prediction ?? "Split vote"}</td>
                    <td>{c.confidence?.toFixed(2) ?? "—"}</td>
                    <td>
                      <i className={"dot " + c.status} />
                      {c.status}
                    </td>
                  </tr>
                  {open === c.id && (
                    <tr>
                      <td colSpan={5} className="detail">
                        <b>{c.text}</b>
                        <p>
                          {c.reason}{" "}
                          {c.votes
                            .map(
                              (v, i) =>
                                run.models[i] +
                                " · " +
                                v.label +
                                " (" +
                                v.score.toFixed(2) +
                                ")",
                            )
                            .join("  /  ")}
                        </p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {!visible.length && <p>No cases match this selection.</p>}
        {visible.length > limit && (
          <button className="more" onClick={() => show(limit + 25)}>
            Show more
          </button>
        )}
      </section>
    </Frame>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
