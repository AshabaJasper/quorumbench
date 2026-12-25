import { X } from "lucide-react";
import type { CSSProperties } from "react";
import { count } from "./names";

export type Cell = [actual: number, decided: number];

/** Rows are the true topic, columns are what the system decided. */
export function Grid({
  labels,
  matrix,
  cell,
  onPick,
}: {
  labels: string[];
  matrix: number[][];
  cell: Cell | null;
  onPick: (cell: Cell) => void;
}) {
  return (
    <>
      <ul className="key">
        <li>
          <span className="swatch wrong">
            <X size={12} strokeWidth={3} aria-hidden="true" />
          </span>
          Wrong topic
        </li>
        <li>
          <span className="swatch right" />
          Right topic
        </li>
        <li>
          <span className="swatch none">0</span>
          Never happened
        </li>
      </ul>
      <div className="scroll">
        <div
          className="grid"
          role="table"
          aria-label="True topic by row, decided topic by column. Only questions handled automatically are counted."
          style={{ "--n": labels.length } as CSSProperties}
        >
          <div role="row" className="heads">
            <span role="columnheader" className="corner">
              True topic, then what it decided
            </span>
            {labels.map((l) => (
              <span role="columnheader" key={l}>
                {l}
              </span>
            ))}
          </div>
          {matrix.map((row, i) => (
            <div role="row" key={labels[i]}>
              <span role="rowheader">{labels[i]}</span>
              {row.map((n, j) => (
                <span role="cell" key={j}>
                  {n === 0 ? (
                    <span className="zero">0</span>
                  ) : (
                    <button
                      className={i === j ? "right" : "wrong"}
                      aria-pressed={cell?.[0] === i && cell[1] === j}
                      aria-label={
                        i === j
                          ? `${count(n, labels[i] + " question")} decided correctly. Show them.`
                          : `${count(n, labels[i] + " question")} mistaken for ${labels[j]}. Show them.`
                      }
                      onClick={() => onPick([i, j])}
                    >
                      {i !== j && <X size={14} strokeWidth={3} aria-hidden="true" />}
                      {n}
                    </button>
                  )}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
