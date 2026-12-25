# How QuorumBench works

This is a walkthrough for someone new to machine learning. It follows one question through the system, then shows how to compare two systems fairly. Links go to the exact lines of code.

## 1. The task

A customer writes: "Why hasn't my transfer gone through yet?" The system must choose one of six topics.

| Short name | Meaning |
| --- | --- |
| Pending | The transfer still shows as pending |
| Failed | It did not go through |
| Declined | It was refused |
| Missing | The recipient has not received it |
| Timing | How long it takes |
| Cancel | The customer wants to stop it |

This is **text classification**: text goes in, one label comes out.

The questions come from BANKING77, a public dataset. [`read()`](../pipeline/train.py#L33) downloads it, checks its fingerprint and keeps the six topics in [`INTENTS`](../pipeline/train.py#L23).

## 2. Two piles of questions

A model must be tested on questions it has not seen. Otherwise it could score well by memory. So there are 873 **training** questions and 240 **test** questions.

One training question was the same as a test question except for small details such as punctuation. [`disjoint_training()`](../pipeline/train.py#L71) removes it.

## 3. Three ways to look at text

A model needs numbers, not words. All three models here use **TF-IDF**: each piece of text gets a weight that is high when it is common in this question but rare in the others. They differ in the pieces they look at. See [`models()`](../pipeline/train.py#L50).

| Name on the page | Pieces | Method |
| --- | --- | --- |
| Word patterns (`Word LR`) | Words and pairs of words | Logistic regression |
| Letter patterns (`Char LR`) | Fragments of 3 to 5 letters | Logistic regression |
| Word counts (`Bayes`) | Words and pairs of words | Complement Naive Bayes |

**Logistic regression** learns a weight for each piece and each topic, adds them up and turns the totals into probabilities. **Naive Bayes** asks which topic makes these words most likely, and treats each word as independent.

Each model gives a probability for every topic. The largest one is its answer, and that probability is its **confidence**.

## 4. The committee

The committee acts only when more than half the models choose the same topic. Its confidence is the average confidence of the models that voted for the winner.

An example: two models say Timing (0.8 and 0.6) and one says Missing (0.9). Timing wins, with confidence (0.8 + 0.6) / 2 = 0.70. The 0.9 does not count, because it backed the other side.

The rule is written twice: [`decide()`](../src/evaluate.ts#L82) for the browser and [`committee_vote()`](../pipeline/analyze.py#L44) for the analysis. Neither sees the true topic.

If confidence is below the **cutoff**, the question goes to a person. Machine learning calls this **selective classification**, or classification with a reject option.

## 5. The unfair comparison

At a cutoff of 0.50 the committee acts on 220 questions and gets 211 right. That is 95.9%. The best single model gets 218 of all 240 right, which is 90.8%.

It is tempting to say the committee wins by five points. But the two numbers have different denominators. The committee skipped its 20 hardest questions, and the single model had to answer them all. A student who skips the hard exam questions also scores a higher percentage on the rest.

## 6. The fair comparison

Give the single model the same right to skip. Sort its answers from most to least confident, keep the first 220, and count the mistakes.

| Method, 220 questions each | Right | Wrong |
| --- | ---: | ---: |
| Letter patterns alone | 212 | 8 |
| Committee of three | 211 | 9 |

The advantage is gone. [`errors_by_coverage()`](../pipeline/analyze.py#L61) does the counting in Python and [`errorsByCoverage()`](../src/curves.ts#L12) does it in the browser.

Why stop at 220? Do it for every number from 1 to 240 and draw the result. That is a **risk-coverage curve**. Coverage is the share of questions handled. Risk is the share of those that went wrong. Lower is better.

![Risk-coverage curves for the three models and the committee](figures/risk-coverage.svg)

Each line starts at 5% coverage, because with only a few questions one mistake swings the rate. The **area** under a line sums it up in one number: the mean error rate over all workloads. See [`area_under_risk_coverage()`](../pipeline/analyze.py#L72).

## 7. Is a gap of one answer real?

With another 240 questions the result would differ a little. Two tools show how much.

- **Exact interval.** 211 right of 220 fits true rates from about 92.4% to 98.1%. See [`exact_interval()`](../pipeline/analyze.py#L78).
- **Paired bootstrap.** Draw 240 questions at random from the test set, with repeats allowed, and redo the comparison. Do that 10,000 times. The middle 95% of the gaps runs from 4 fewer to 3 more right answers for the committee. See [`paired_bootstrap()`](../pipeline/analyze.py#L143).

![The share right for each method at the same workload, with intervals](figures/equal-coverage.svg)

Zero is inside that range, so the data cannot separate the two. The honest claim is "no measurable gain". It is not proof that they are equal.

The same care applies to a perfect score. At a cutoff of 0.90 the committee gets 78 of 78 right. The interval still goes down to about 95.4%.

## 8. Choosing without peeking

If you try many cutoffs on the test questions and report the best one, the test is no longer a fair exam. You have tuned the system to it.

The repair is **cross-validation**. Split the training questions into five parts. Train on four, predict the fifth, and rotate. Every training question then has a prediction from a model that never saw it. (One exception: a training question appears twice and its copies fall in different parts. That affects 2 of 873 predictions.) These are **out-of-fold** predictions. See [`predictions()`](../pipeline/analyze.py#L171).

Cross-validation was used rather than one held-out part because 873 questions is not many. All of them can be used for both training and choosing. The price is five extra rounds of training, which take seconds here.

Three things are chosen this way: the best single model, the calibration in the next section, and a cutoff. [`choose_cutoff()`](../pipeline/analyze.py#L134) takes the lowest cutoff with at most 5% wrong. The test questions are then used once:

| Method | Cutoff | Handled | Right | Wrong |
| --- | ---: | ---: | ---: | ---: |
| Letter patterns | 0.49 | 220 | 212 | 8 |
| Committee of three | 0.45 | 224 | 212 | 12 |

The committee aimed for 5% wrong and got 5.4%. A target met on training questions is not a promise.

The 0.50 cutoff that the page opens with is older. It was picked while looking at test results. The page says so.

## 9. Does 0.80 mean 80%?

A model is **calibrated** if its answers with confidence 0.80 are right about 80% of the time. [`reliability()`](../pipeline/analyze.py#L90) groups answers by confidence and compares the two. The weighted average gap is the **expected calibration error**.

![Stated confidence against how often it was right, before and after correction](figures/calibration.svg)

On the dotted line, confidence and accuracy match. The grey lines sit mostly above it: the models are right more often than they claim. Points at low confidence rest on a few answers each, so they jump around.

**Temperature scaling** corrects this with one number per model. [`fit_temperature()`](../pipeline/analyze.py#L117) finds the number that best explains the out-of-fold answers. [`soften()`](../pipeline/analyze.py#L110) applies it. A model's answer never changes, only its confidence.

| Method | Gap before (points) | Gap after (points) |
| --- | ---: | ---: |
| Word patterns | 8.8 | 3.8 |
| Letter patterns | 7.0 | 2.5 |
| Word counts (Naive Bayes) | 20.9 | 4.7 |
| Committee | 13.9 | 3.3 |

Calibration makes the number easier to trust. It does not rescue the committee. With corrected confidences, at 220 questions each, the committee gets 209 right and the letter-pattern model 211.

## 10. Why the committee does not help

A vote helps when the voters make different mistakes. Here they mostly make the same ones. The letter-pattern model gets 22 test questions wrong. For 15 of those, all three models are wrong. [`shared_mistakes()`](../pipeline/analyze.py#L247) counts them.

You can see it on the page. Press "Find a repeated mistake" and read the chips under each question.

## 11. What the cutoff costs

Moving the committee's cutoff from 0.50 to 0.70 cuts mistakes from 9 to 2. It also sends 61 questions to a person instead of 20. That is 41 more reviews to avoid 7 mistakes, or about 6 reviews for each one. If a mistake costs more than 6 reviews, and the person is always right, the move pays off. Neither cost was measured here.

## 12. From Python to the page

1. [`train.py`](../pipeline/train.py#L77) writes every vote to `src/run.json`.
2. [`study()`](../pipeline/analyze.py#L254) writes the comparison to `src/analysis.json`, and [`figures.py`](../pipeline/figures.py#L134) draws the figures.
3. The page loads both files. [`evaluate()`](../src/evaluate.ts#L112) and [`methods()`](../src/curves.ts#L22) recompute the results when a control moves.
4. [A test](../tests/curves.test.ts#L29) checks that both languages give the same curves.

## Try it in class

1. Before showing the answer, ask who thinks three models beat one. Then show section 5 and ask what is wrong with it.
2. Set the cutoff to 0.90. No mistakes are left. Ask whether that system is perfect.
3. Turn on "All three must agree". Mistakes fall from 9 to 7. Then look at the single model at that same workload: it makes 6.
