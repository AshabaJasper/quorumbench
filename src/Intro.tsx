import { ArrowUpRight } from "lucide-react";
import { COMMITTEE } from "./curves";
import { REPO, count, nameOf } from "./names";
import study from "./analysis.json";

const { kept, questions, single, methods, committeeMinusSingle } = study.test;
const rows = methods as Record<string, { right: number }>;
const together = rows[COMMITTEE].right;
const alone = rows[single].right;
const [low, high] = committeeMinusSingle.right;

export function Masthead() {
  return (
    <header className="masthead">
      <div className="wrap">
        <a className="brand" href="#top">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <circle cx="7" cy="7" r="4" />
            <circle cx="17" cy="7" r="4" />
            <circle cx="12" cy="16.5" r="4" className="odd" />
          </svg>
          QuorumBench
        </a>
        <nav aria-label="Author and code">
          <a href="https://ashabajasper.github.io/AshabaJasper/">
            Ashaba Jasper<span className="wide"> - ML and data portfolio</span>
          </a>
          <a href={REPO}>
            Code <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </nav>
      </div>
    </header>
  );
}

/** One mark per test question: right, wrong, or passed to a person. */
function Tally({ id, right }: { id: string; right: number }) {
  const columns = 40;
  const wrong = kept - right;
  const person = questions - kept;
  return (
    <figure className={"tally " + (id === COMMITTEE ? "committee" : "single")}>
      <figcaption>
        <b>{id === COMMITTEE ? "Committee of three" : `One model: ${nameOf(id).toLowerCase()}`}</b>
        <span>
          {right} right, <em>{wrong} wrong</em>, {person} sent to a person
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${columns * 12 - 2} ${Math.ceil(questions / columns) * 12 - 2}`}
        aria-hidden="true"
      >
        {Array.from({ length: questions }, (_, i) => {
          const x = (i % columns) * 12;
          const y = Math.floor(i / columns) * 12;
          if (i < right)
            return <rect key={i} className="right" x={x} y={y} width="10" height="10" rx="2" />;
          if (i < kept)
            return (
              <g key={i} className="wrong">
                <rect x={x} y={y} width="10" height="10" rx="2" />
                <path d={`M${x + 3} ${y + 3}l4 4m0-4l-4 4`} />
              </g>
            );
          return (
            <rect key={i} className="person" x={x + 0.75} y={y + 0.75} width="8.5" height="8.5" rx="2" />
          );
        })}
      </svg>
    </figure>
  );
}

export function Question() {
  const gap = alone - together;
  return (
    <section className="question" aria-labelledby="question">
      <div>
        <h1 id="question">
          Does a committee of models beat one model that is allowed to say "not sure"?
        </h1>
        <p className="answer">
          <strong>Here: no.</strong> Each side answers the {kept} of {questions} bank
          questions it is most sure about and passes the rest to a person. The committee
          of three gets {together} right. The best single model gets {alone}.
        </p>
        <p className="caveat">
          A gap of {gap} is too small to rank them. Resampling the questions gives a 95%
          interval from {Math.abs(low)} fewer to {high} more right answers for the committee. Three models cost more to run and showed no measurable gain.
        </p>
      </div>
      <div className="tallies">
        <Tally id={COMMITTEE} right={together} />
        <Tally id={single} right={alone} />
        <p className="small">Each mark is one test question.</p>
      </div>
    </section>
  );
}

export function Facts() {
  return (
    <section aria-labelledby="facts">
      <h2 id="facts">What you are looking at</h2>
      <dl className="facts">
        <div>
          <dt>Real questions, public data</dt>
          <dd>
            Customer questions about money transfers from BANKING77, a public research
            dataset. {study.trainQuestions} were used for training and {study.testQuestions}{" "}
            were held back for testing. Nothing here is generated.
          </dd>
        </div>
        <div>
          <dt>Three small models vote on the topic</dt>
          <dd>
            Each model sorts a question into one of six topics and states how confident it
            is. If most agree and are confident enough, the system acts. If not, a person
            decides.
          </dd>
        </div>
        <div>
          <dt>Mistakes at the same workload</dt>
          <dd>
            Anyone looks accurate if they skip the hard questions. So every method must
            handle the same number of questions before its mistakes are counted.
          </dd>
        </div>
      </dl>
    </section>
  );
}

const points = (x: number) => (x * 100).toFixed(1);

export function HowItWorks() {
  const checks = study.cutoffs as Record<
    string,
    { cutoff: number; test: { kept: number; right: number } }
  >;
  const gaps = study.calibration as Record<
    string,
    { before: { error: number }; after: { error: number } }
  >;
  return (
    <section aria-labelledby="how">
      <h2 id="how">How it works</h2>
      <ol className="flow">
        <li>
          <b>Question</b>
          <span>"Why hasn't my transfer gone through yet?"</span>
        </li>
        <li>
          <b>Three models</b>
          <span>Each gives a topic and a confidence</span>
        </li>
        <li>
          <b>Vote</b>
          <span>More than half must pick the same topic</span>
        </li>
        <li>
          <b>Confidence check</b>
          <span>The winning votes must be sure enough</span>
        </li>
        <li className="split">
          <span className="act">
            <b>Yes</b> Act on it
          </span>
          <span className="ask">
            <b>No</b> Send to a person
          </span>
        </li>
      </ol>
      <div className="two">
        <div className="prose">
          <p>
            The three models learn from the same {study.trainQuestions} questions but look
            at different things: words, fragments of letters, and word counts. The committee
            takes a majority vote, and its confidence is the average confidence of the models
            that voted for the winner.
          </p>
          <p>
            To compare fairly, the answers of each method are sorted from most to least
            confident. Then the mistakes are counted as more and more answers are accepted.
            That gives one line per method on the chart.
          </p>
          <p>
            Why does the committee not help here? Its members fail together. Of the{" "}
            {study.mistakes.single} test questions the best model gets wrong,{" "}
            {study.mistakes.everyone} are wrong for all three. A vote cannot fix a mistake that
            everyone makes.
          </p>
          <p>
            <a href={REPO + "/blob/main/docs/how-it-works.md"}>
              Read the full walkthrough, with the code
            </a>
          </p>
        </div>
        <div className="checks">
          <h3>Can the confidence be trusted?</h3>
          <p>
            Not as it comes. The models are more often right than they claim. A one-number
            correction (temperature scaling), fitted on training questions only, closes most
            of the gap.
          </p>
          <table>
            <caption>
              Average gap between stated confidence and how often it was right, in percentage
              points, on the test questions
            </caption>
            <thead>
              <tr>
                <th scope="col">Method</th>
                <th scope="col">Before</th>
                <th scope="col">After</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(gaps).map(([id, g]) => (
                <tr key={id}>
                  <th scope="row">{nameOf(id)}</th>
                  <td>{points(g.before.error)}</td>
                  <td>{points(g.after.error)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>What if the setting is chosen without peeking?</h3>
          <p>
            The {study.settings.defaultCutoff.toFixed(2)} the tool opens with was picked while
            looking at test results. So a second setting was chosen on training questions
            only, aiming for at most {study.settings.targetError * 100}% wrong, then tried once
            on the test questions.
          </p>
          <ul className="plain">
            {Object.entries(checks).map(([id, c]) => (
              <li key={id}>
                <b>{nameOf(id)}</b>, confidence {c.cutoff.toFixed(2)}: handled {c.test.kept},{" "}
                {c.test.right} right, {c.test.kept - c.test.right} wrong.
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function Limits() {
  return (
    <section aria-labelledby="limits">
      <h2 id="limits">Limits</h2>
      <ul className="limits">
        <li>
          The test is small: {count(study.testQuestions, "question")}. A real difference of a
          few answers in either direction could be hidden.
        </li>
        <li>
          It covers 6 of the dataset's 77 topics, all about money transfers, in English. The
          result may not carry over to other topics.
        </li>
        <li>
          The three models are simple and learn from the same questions. A committee of very
          different models was not tested and could do better.
        </li>
        <li>
          The opening setting of {study.settings.defaultCutoff.toFixed(2)} was chosen after
          seeing test results. The check above, made without them, tells the same story.
        </li>
        <li>
          "Sent to a person" assumes the person gets it right. Nobody measured that, or what
          a mistake costs.
        </li>
      </ul>
    </section>
  );
}

export function Footer() {
  return (
    <footer>
      <p>
        Data: <a href="https://huggingface.co/datasets/PolyAI/banking77">BANKING77</a> by PolyAI
        (Casanueva et al., 2020), licensed{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Six topics kept,
        labels shortened.
      </p>
      <p>
        Code: <a href={REPO}>AshabaJasper/quorumbench</a>,{" "}
        <a href={REPO + "/blob/main/LICENSE"}>MIT licence</a>.
      </p>
    </footer>
  );
}
