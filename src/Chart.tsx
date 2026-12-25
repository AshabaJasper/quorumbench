import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { COMMITTEE, type Method } from "./curves";
import { count, percent } from "./names";

const PAD = { top: 32, right: 14, bottom: 46, left: 46 };

export function lineClass(id: string, rival: string, index: number) {
  if (id === COMMITTEE) return "line committee";
  if (id === rival) return "line single";
  return "line other dash" + (index % 6);
}

/** Share wrong (y) against share handled (x). One line per method. */
export function Chart({
  lines,
  rival,
  total,
  kept,
  name,
}: {
  name: (id: string) => string;
  lines: Method[];
  rival: string;
  total: number;
  kept: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(840);
  const [hover, setHover] = useState<number | null>(null);
  // Measured before the first paint, so the chart is never shown at a guessed width.
  useLayoutEffect(() => {
    setWidth(box.current!.clientWidth);
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  const height = width < 560 ? 300 : 380;
  const right = width - PAD.right;
  const bottom = height - PAD.bottom;
  // Below 5% of questions a single mistake swings the rate, so lines start there.
  const first = Math.max(1, Math.ceil(total * 0.05));
  const rate = (m: Method, k: number) => m.errors[k - 1] / k;
  let peak = 0.02;
  for (const { errors } of lines)
    for (let k = first; k <= errors.length; k++) peak = Math.max(peak, errors[k - 1] / k);
  const step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.25].find((s) => (peak * 1.08) / s <= 6) ?? 0.25;
  const top = Math.min(1, Math.ceil((peak * 1.08) / step) * step);
  const x = (k: number) => PAD.left + (k / total) * (right - PAD.left);
  const y = (share: number) => bottom - (share / top) * (bottom - PAD.top);

  const at = hover ?? kept;
  const longest = Math.max(...lines.map((m) => m.errors.length));
  function move(e: PointerEvent<SVGSVGElement>) {
    const left = e.currentTarget.getBoundingClientRect().left;
    const share = (e.clientX - left - PAD.left) / (right - PAD.left);
    setHover(Math.min(longest, Math.max(1, Math.round(share * total))));
  }
  const labelled = lines.filter((m) => m.id === COMMITTEE || m.id === rival);
  // The label sits above the plot, centred on the marker but never past an edge.
  const labelAt = Math.min(right - 106, Math.max(PAD.left + 80, x(at)));

  return (
    <div className="chart" ref={box}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={
          "Line chart. The share of answers that are wrong rises as more questions are handled automatically. " +
          (kept
            ? `At the current setting, ${kept} of ${total} handled: ` +
              labelled
                .filter((m) => m.errors.length >= kept)
                .map((m) => `${name(m.id)} ${m.errors[kept - 1]} wrong`)
                .join(", ") +
              ". "
            : "") +
          "The table below the chart gives the numbers."
        }
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={() => setHover(null)}
      >
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((s) => (
          <g key={s} className="tick">
            <line x1={PAD.left} x2={right} y1={y(s)} y2={y(s)} />
            <text x={PAD.left - 8} y={y(s) + 4} textAnchor="end">
              {Math.round(s * 100)}%
            </text>
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((s) => (
          <g key={s} className="tick">
            <text
              x={x(s * total)}
              y={bottom + 19}
              textAnchor={s === 0 ? "start" : s === 1 ? "end" : "middle"}
            >
              {s * 100}%
            </text>
          </g>
        ))}
        <text className="axis" x={(PAD.left + right) / 2} y={height - 6} textAnchor="middle">
          Share of questions handled automatically
        </text>
        {/* Committee last, so it is drawn on top. */}
        {[...lines].reverse().map((m) => (
          <path
            key={m.id}
            className={lineClass(m.id, rival, lines.indexOf(m))}
            d={m.errors
              .slice(first - 1)
              .map((e, i) => `${i ? "L" : "M"}${x(first + i).toFixed(1)} ${y(e / (first + i)).toFixed(1)}`)
              .join("")}
          />
        ))}
        {at > 0 && (
          <g className="marker">
            <line x1={x(at)} x2={x(at)} y1={PAD.top} y2={bottom} />
            {[...labelled].reverse().map((m) =>
              m.errors.length >= at ? (
                <circle
                  key={m.id}
                  className={m.id === COMMITTEE ? "committee" : "single"}
                  cx={x(at)}
                  cy={y(Math.min(top, rate(m, at)))}
                  r="5.5"
                />
              ) : null,
            )}
            <text x={labelAt} y={PAD.top - 14} textAnchor="middle">
              {hover === null ? "Your setting: " : ""}
              {at} of {total} handled
            </text>
          </g>
        )}
      </svg>
      <Comparison lines={lines} rival={rival} at={at} total={total} live={hover === null} name={name} />
    </div>
  );
}

/** Legend and numbers in one table: everybody keeps the same number of answers. */
function Comparison({
  lines,
  rival,
  at,
  total,
  live,
  name,
}: {
  name: (id: string) => string;
  lines: Method[];
  rival: string;
  at: number;
  total: number;
  live: boolean;
}) {
  if (!at)
    return (
      <p className="verdict">
        No answer clears this setting, so there is nothing to compare. Lower the confidence
        needed to act.
      </p>
    );
  const wrong = (id: string) => lines.find((m) => m.id === id)?.errors[at - 1];
  const committee = wrong(COMMITTEE);
  const single = wrong(rival);
  const verdict =
    committee === undefined || single === undefined
      ? "One of the two does not answer this many questions, so they cannot be compared here."
      : committee === single
        ? `The committee and ${name(rival)} make the same number of mistakes: ${committee}.`
        : `The committee makes ${count(Math.abs(committee - single), "mistake")} ${
            committee > single ? "more" : "fewer"
          } than ${name(rival)} alone.`;
  return (
    <>
      <p className="verdict">
        <strong>Same workload, {at} questions each.</strong> {verdict}
      </p>
      <table className="legend">
        <caption className="hidden">
          Right and wrong answers when each method keeps its {at} most confident of {total}
          {live ? " (your setting)" : ""}
        </caption>
        <thead>
          <tr>
            <th scope="col">Method</th>
            <th scope="col">Right</th>
            <th scope="col">Wrong</th>
            <th scope="col">Share wrong</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((m, i) => {
            const errors = m.errors[at - 1];
            return (
              <tr key={m.id} className={m.id === COMMITTEE || m.id === rival ? "main" : ""}>
                <th scope="row">
                  <svg width="30" height="10" aria-hidden="true">
                    <path className={lineClass(m.id, rival, i)} d="M1 5H29" />
                  </svg>
                  {name(m.id)}
                </th>
                {errors === undefined ? (
                  <td colSpan={3}>Does not answer this many</td>
                ) : (
                  <>
                    <td>{at - errors}</td>
                    <td>{errors}</td>
                    <td>{percent(errors / at)}</td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
