# QuorumBench

[![Verify](https://github.com/AshabaJasper/quorumbench/actions/workflows/check.yml/badge.svg)](https://github.com/AshabaJasper/quorumbench/actions/workflows/check.yml)

**A fair test of whether three voting text classifiers beat one classifier that may say "not sure". On this data, they do not.**

[Open the live demo](https://ashabajasper.github.io/AshabaJasper/quorumbench/) or its [Vercel copy](https://quorumbench-ashaba.vercel.app). Read the [walkthrough](docs/how-it-works.md) or the [design notes](docs/design.md).

[![The QuorumBench page: the question, the answer and two grids of 240 test questions](docs/demo.png)](https://ashabajasper.github.io/AshabaJasper/quorumbench/)

## The question

A bank wants to sort customer questions by topic. Some can be handled automatically. The unsure ones should go to a person.

One common idea is a committee: train three models, let them vote, and act only when most agree. Another is simpler: use one model, and let it pass on the questions it is least confident about. Is the committee worth the extra work?

The trap is the comparison. A committee that skips 20 hard questions looks better than a model that must answer everything. That is not a fair contest. Here every method handles the same number of questions.

## The answer

No. When each method handles its 220 most confident of 240 test questions, the committee gets 211 right and the best single model gets 212.

![Risk-coverage chart. The committee and the letter-pattern model overlap across the whole range](docs/figures/risk-coverage.svg)

| Method, 220 of 240 handled | Right | Wrong | Share right | 95% interval |
| --- | ---: | ---: | ---: | ---: |
| Letter patterns | 212 | 8 | 96.4% | 93.0% to 98.4% |
| Committee of three | 211 | 9 | 95.9% | 92.4% to 98.1% |
| Average of the three probabilities | 210 | 10 | 95.5% | 91.8% to 97.8% |
| Word patterns | 206 | 14 | 93.6% | 89.6% to 96.5% |
| Word counts (Naive Bayes) | 203 | 17 | 92.3% | 87.9% to 95.4% |

A gap of one answer does not rank the first two. Resampling the test questions 10,000 times gives a 95% interval from 4 fewer to 3 more right answers for the committee. The finding is "no measurable gain", not "the committee is worse".

- **The larger check agrees.** On 873 training questions, scored by cross-validation, each keeps 772. The committee gets 736 right and the letter-pattern model 737.
- **One result leans the other way.** On those training questions the committee's mean error over all workloads is a little lower (0.0125 against 0.0144). The interval for that gap includes zero.
- **Why voting does not help.** The letter-pattern model gets 22 of the 240 test questions wrong. For 15 of them, all three models are wrong. A vote cannot fix a mistake that everyone makes.

All numbers come from [`pipeline/analyze.py`](pipeline/analyze.py) and are saved in [`src/analysis.json`](src/analysis.json). A test checks this table against that file.

### Can the confidence be trusted?

Not as it comes. The models are right more often than they claim. Temperature scaling, a correction with one number per model, was fitted on training questions only. It cut the average gap between confidence and accuracy on the test questions from 7.0 to 2.5 points for the letter-pattern model, and from 13.9 to 3.3 for the committee.

### What if the cutoff is chosen without the test questions?

The page opens at a cutoff of 0.50, which was picked while looking at test results. So a second cutoff was chosen on training questions only, with a target of at most 5% wrong. It was then used once on the test questions.

| Method | Cutoff | Handled | Right | Wrong |
| --- | ---: | ---: | ---: | ---: |
| Letter patterns | 0.49 | 220 | 212 | 8 |
| Committee of three | 0.45 | 224 | 212 | 12 |

The committee handled four more questions and got no more of them right.

## How it works

```mermaid
flowchart LR
  A[BANKING77: 6 topics] --> B[873 training questions]
  A --> C[240 test questions]
  B --> D[Train three models]
  B --> E[Cross-validation]
  E --> F[Choose best model, cutoff and calibration]
  D --> G[Predict the test questions]
  C --> G
  G --> H[Vote and confidence]
  H --> I[Count mistakes at equal workload]
  F --> I
  I --> J[Web page and figures]
```

1. Three small scikit-learn models learn the topics. They look at words, at fragments of letters, and at word counts.
2. Each gives a topic and a confidence. The committee takes a majority vote. Its confidence is the average over the models that voted for the winner.
3. Answers are sorted by confidence. Mistakes are counted as more answers are accepted. That gives one risk-coverage line per method.
4. The browser repeats the voting and counting, so the controls respond at once. Tests confirm that the Python and browser results are the same.

The [walkthrough](docs/how-it-works.md) explains each step with links to the code.

## Run it yourself

The web page needs Node.js 24 or later. It has no server and needs no key.

```sh
git clone https://github.com/AshabaJasper/quorumbench.git
cd quorumbench
npm ci
npm test
npm run dev
```

The analysis needs Python 3.13. It downloads the dataset and checks its fingerprint (SHA-256).

```sh
python -m pip install -r requirements.txt
python pipeline/train.py             # writes src/run.json
python pipeline/analyze.py           # writes src/analysis.json and docs/figures/
python pipeline/analyze.py --check   # recomputes and compares, writes nothing
python -m unittest discover -s pipeline
```

To use your own predictions, open a JSON file on the page. A sample file is linked there, and the format is in the [design notes](docs/design.md#file-format). A command-line check can stop a release that falls below set limits:

```sh
node --experimental-strip-types cli/check.ts src/run.json 0.50 0.90 0.65
```

The numbers are the cutoff, the lowest accepted accuracy and the lowest accepted coverage.

## What is real and what is simulated

| Part | Status |
| --- | --- |
| Questions and true topics | Real. From BANKING77, a public research dataset |
| Model predictions and confidences | Real output of the models in this repository |
| "Sent to a person" | A count only. No person reviewed anything |
| Sample file for import | Invented: 12 questions about online orders, to show the format |

There is no language model (LLM) in this project.

## Design decisions

- **Equal workload.** Accuracy is compared only when every method handles the same number of questions.
- **Choices use training questions only.** The best single model, the second cutoff and the calibration all come from 5-fold cross-validation. The opening cutoff of 0.50 is the exception, and the page says so.
- **Small models.** The subject is how to evaluate, so the models are quick to train and easy to explain.
- **One rule in two languages.** The vote is written in Python and in TypeScript. Shared results in the tests stop them drifting apart.
- **The duplicate is removed.** One training question matched a test question, so it was dropped from training.

## Limits

- 240 test questions is a small sample. A real difference of a few answers could be hidden.
- Only 6 of 77 topics are covered, all about money transfers, in English.
- The three models are simple and share the same training data. More varied models were not tested.
- The opening cutoff was chosen after seeing test results.
- The cost of a mistake, and how often a person gets a question right, were not measured.

## Data and licence

[BANKING77](https://huggingface.co/datasets/PolyAI/banking77) by PolyAI: Casanueva et al. (2020), [Efficient Intent Detection with Dual Sentence Encoders](https://arxiv.org/abs/2003.04807), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The saved [run](src/run.json) keeps six topics, shortens their names and adds predictions.

The code is under the [MIT licence](LICENSE). Made by [Ashaba Jasper](https://ashabajasper.github.io/AshabaJasper/).
