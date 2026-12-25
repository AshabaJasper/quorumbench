import { Check, UserRound, X } from "lucide-react";
import { useState } from "react";
import type { Run, Status, evaluate } from "./evaluate";
import type { Cell } from "./Grid";
import { belowCutoff, inWords } from "./names";

type Result = ReturnType<typeof evaluate>["results"][number];
export type Filter = "All" | Status;
const ORDER: Status[] = ["Wrong", "Person", "Right"];
const NAMES: Record<Filter, string> = {
  All: "All",
  Wrong: "Wrong",
  Person: "Sent to a person",
  Right: "Right",
};
const ICONS = { Wrong: X, Person: UserRound, Right: Check };
const PAGE = 8;

function outcome(c: Result, voters: number) {
  if (c.reason === "No majority") return "No topic won more than half the votes.";
  if (c.reason === "Not all agree")
    return `Most said ${c.majority}, but not all ${inWords(voters)} agreed.`;
  if (c.reason === "Low confidence")
    return `The vote went to ${c.majority}, but the confidence was only ${belowCutoff(c.confidence!)}.`;
  return `The committee decided ${c.prediction}, confidence ${c.confidence!.toFixed(2)}.`;
}

type Naming = (id: string) => string;

function Case({ c, run, name }: { c: Result; run: Run; name: Naming }) {
  const Icon = ICONS[c.status];
  return (
    <li className="case">
      <p className="text">{c.text}</p>
      <span className={"status " + c.status}>
        <Icon size={14} strokeWidth={2.5} aria-hidden="true" />
        {NAMES[c.status]}
      </span>
      <p className="outcome">
        True topic: <b>{c.gold}</b>. {outcome(c, run.models.length)}
      </p>
      <ul className="votes" aria-label="The votes">
        {c.votes.map((v, i) => {
          const right = v.label === c.gold;
          return (
            <li key={run.models[i]} className={right ? "Right" : "Wrong"}>
              {right ? (
                <Check size={14} strokeWidth={2.5} aria-label="Right" />
              ) : (
                <X size={14} strokeWidth={2.5} aria-label="Wrong" />
              )}
              <span>{name(run.models[i])}</span>
              <b>{v.label}</b>
              <span>{v.score.toFixed(2)}</span>
            </li>
          );
        })}
      </ul>
    </li>
  );
}

export function Cases({
  run,
  results,
  cell,
  filter,
  onFilter,
  name,
}: {
  name: Naming;
  run: Run;
  results: Result[];
  cell: Cell | null;
  filter: Filter;
  onFilter: (f: Filter) => void;
}) {
  // A new selection starts again from the first page.
  const selection = cell ? cell.join() : filter;
  const [shown, setShown] = useState({ selection, limit: PAGE });
  const limit = shown.selection === selection ? shown.limit : PAGE;
  const picked = cell?.map((i) => run.labels[i]);
  const visible = results
    .filter((r) =>
      picked
        ? r.gold === picked[0] && r.prediction === picked[1] && r.status !== "Person"
        : filter === "All" || r.status === filter,
    )
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const total = (f: Filter) =>
    f === "All" ? results.length : results.filter((r) => r.status === f).length;
  return (
    <>
      <div className="filters" role="group" aria-label="Which questions to list">
        {(["All", ...ORDER] as Filter[]).map((f) => (
          <button key={f} aria-pressed={!cell && filter === f} onClick={() => onFilter(f)}>
            {NAMES[f]} <span>{total(f)}</span>
          </button>
        ))}
      </div>
      <p className="showing" role="status">
        {picked
          ? picked[0] === picked[1]
            ? `${picked[0]} questions it got right: ${visible.length}.`
            : `${picked[0]} questions it mistook for ${picked[1]}: ${visible.length}.`
          : `Showing ${Math.min(limit, visible.length)} of ${visible.length}.`}
        {picked && (
          <button onClick={() => onFilter("All")}>
            <X size={14} aria-hidden="true" /> Clear
          </button>
        )}
      </p>
      {visible.length ? (
        <ul className="cases">
          {visible.slice(0, limit).map((c) => (
            <Case key={c.id} c={c} run={run} name={name} />
          ))}
        </ul>
      ) : (
        <div className="empty">
          <p>
            {picked
              ? "At this setting, that mix-up no longer happens among the questions handled automatically."
              : filter === "Wrong"
                ? "No handled question was answered wrongly at this setting. See which ones were passed on instead."
                : filter === "Person"
                  ? "Every question was handled automatically. Raise the confidence needed to send some to a person."
                  : "Nothing is handled automatically at this setting. Lower the confidence needed to act."}
          </p>
          <button onClick={() => onFilter(filter === "Wrong" && !picked ? "Person" : "All")}>
            {filter === "Wrong" && !picked
              ? "Show questions sent to a person"
              : "Show all questions"}
          </button>
        </div>
      )}
      {visible.length > limit && (
        <button className="more" onClick={() => setShown({ selection, limit: limit + 20 })}>
          Show {Math.min(20, visible.length - limit)} more
        </button>
      )}
    </>
  );
}
