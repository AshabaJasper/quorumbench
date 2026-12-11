# QuorumBench

[![Verify](https://github.com/AshabaJasper/quorumbench/actions/workflows/check.yml/badge.svg)](https://github.com/AshabaJasper/quorumbench/actions/workflows/check.yml) &nbsp; **[Open live demo](https://quorumbench-ashaba.vercel.app)** · [Design notes](docs/design.md) · [MIT license](LICENSE) · [Ashaba Joshua Jasper](https://ashabajasper.dev)

**What should a support router send to a human?** QuorumBench takes saved model predictions and separates two questions. How often can the system act, and how often is it right when it does?

At the default majority policy and a 0.50 score threshold, the router accepts **220 of 240** held-out transfer questions. **211 are correct**, nine are wrong and 20 go to review. The 95.9% figure describes only the accepted cases.

**Try it** &nbsp; Select the two cases where **Pending** was predicted as **Missing**. Expand a case to compare the three votes. Then require unanimity and watch the review queue change.

[![Confusion matrix, review policy and individual model scores for six transfer intents](docs/demo.png)](https://quorumbench-ashaba.vercel.app)

## Read the result

| Method | Correct / routed | Coverage | Accuracy on routed cases |
| --- | ---: | ---: | ---: |
| Word TF–IDF + logistic regression | 215 / 240 | 100% | 89.6% |
| Character TF–IDF + logistic regression | 218 / 240 | 100% | 90.8% |
| Complement Naive Bayes | 214 / 240 | 100% | 89.2% |
| Majority with review | 211 / 220 | 91.7% | 95.9% |

The ensemble leaves 20 questions for a reviewer. Compare these policies using the cost of an error and the cost of review. A low-volume queue may tolerate more referrals. A fully automated system cannot assume that a reviewer will resolve them.

## Check a model release

```sh
node --experimental-strip-types cli/check.ts src/run.json 0.50 0.90 0.65
```

The three numbers set the vote threshold, minimum accepted accuracy and minimum coverage. The process exits unsuccessfully if either requirement fails or no cases are accepted. Use **Import run** to inspect your own predictions from classifiers or LLMs. The [run format](docs/design.md) works without API credentials.

## Reproduce the demo

Use Python 3.13 in a virtual environment. The script downloads checksum-verified public splits and fits all vectorizers on training examples only.

```sh
python -m pip install -r requirements.txt
python pipeline/train.py
python -m unittest discover -s pipeline
```

The [training script](pipeline/train.py) selects 874 training and 240 test examples across six related intents. The [policy engine](src/evaluate.ts) never receives the answer key during voting. The [test suite](tests/evaluate.test.ts) checks ties, abstention, invalid inputs and coverage.

**Scope.** These are conventional NLP baselines on a deliberately narrow subset. Scores across models are uncalibrated. There is no live LLM call or claim about accuracy on all 77 intents.

## Run locally

Use Node.js 24 and npm. The demo runs in the browser without an API key.

```sh
git clone https://github.com/AshabaJasper/quorumbench.git
cd quorumbench
npm ci
npm test
npm run build
npm run dev
```

Open the local URL printed by Vite. For changes, include a small regression test and run the checks above. [Design notes](docs/design.md) explain the data contract and tradeoffs.

## Data and license

[BANKING77](https://huggingface.co/datasets/PolyAI/banking77) by PolyAI, Casanueva et al. (2020), [Efficient Intent Detection with Dual Sentence Encoders](https://arxiv.org/abs/2003.04807), is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The bundled [evaluation run](src/run.json) retains selected utterances, shortens the labels and adds predictions.

Code is available under the [MIT license](LICENSE).
