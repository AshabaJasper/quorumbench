import json
import unittest

import numpy as np

import analyze as a

NONE = float("nan")


class VoteTests(unittest.TestCase):
    def test_majority_uses_only_the_winning_scores(self):
        picks, confidence = a.committee_vote(
            np.array([[1, 2, 1], [0, 1, 2]]), np.array([[0.9, 0.8, 0.1], [1, 1, 1]])
        )
        self.assertEqual(picks.tolist(), [1, -1])
        self.assertAlmostEqual(confidence[0], 0.5)
        self.assertTrue(np.isnan(confidence[1]))


class RiskCoverageTests(unittest.TestCase):
    def test_errors_follow_confidence_and_skip_unanswered(self):
        confidence = np.array([0.2, 0.9, NONE, 0.6])
        correct = np.array([False, True, False, False])
        self.assertEqual(a.errors_by_coverage(confidence, correct).tolist(), [0, 1, 2])

    def test_area_is_the_mean_error_rate(self):
        self.assertAlmostEqual(a.area_under_risk_coverage(np.array([0, 1, 2]), 2), 0.25)

    def test_cutoff_is_the_lowest_that_meets_the_target(self):
        confidence = np.array([0.9, 0.8, 0.5, 0.3])
        correct = np.array([True, True, True, False])
        self.assertEqual(a.choose_cutoff(confidence, correct, 0.0), 0.31)
        self.assertEqual(a.at_cutoff(confidence, correct, 0.5), (3, 3))

    def test_no_cutoff_when_the_target_is_out_of_reach(self):
        self.assertIsNone(a.choose_cutoff(np.array([0.9]), np.array([False]), 0.05))


class SharedMistakeTests(unittest.TestCase):
    def test_counts_only_questions_every_model_missed(self):
        answers = {"x": (None, np.array([0, 0, 1], bool)), "y": (None, np.array([0, 1, 0], bool))}
        self.assertEqual(a.shared_mistakes(answers, "x", ["x", "y"]), {"single": 2, "everyone": 1})


class UncertaintyTests(unittest.TestCase):
    def test_exact_interval_known_values(self):
        low, high = a.exact_interval(8, 10)
        self.assertAlmostEqual(low, 0.4439, places=4)
        self.assertAlmostEqual(high, 0.9748, places=4)
        self.assertEqual(a.exact_interval(5, 5)[1], 1.0)
        self.assertEqual(a.exact_interval(0, 5)[0], 0.0)

    def test_bootstrap_of_a_method_against_itself_is_zero(self):
        pair = (np.linspace(0.1, 0.9, 20), np.arange(20) % 3 > 0)
        gap = a.paired_bootstrap(pair, pair, 10, resamples=50)
        self.assertEqual(gap, {"right": [0.0, 0.0], "area": [0.0, 0.0]})


class CalibrationTests(unittest.TestCase):
    def test_gap_between_confidence_and_accuracy(self):
        bins, gap = a.reliability(np.array([0.8, 0.8, 1.0, NONE]), np.array([1, 0, 1, 0]))
        self.assertEqual([b["count"] for b in bins], [2, 1])
        self.assertAlmostEqual(gap, 0.2)

    def test_temperature_keeps_the_choice_and_recovers_the_scale(self):
        rng = np.random.default_rng(1)
        honest = rng.dirichlet([0.4] * 4, 4000)
        truth = np.array([rng.choice(4, p=row) for row in honest])
        shy = a.soften(honest, 2.0)
        self.assertTrue((shy.argmax(axis=1) == honest.argmax(axis=1)).all())
        self.assertAlmostEqual(a.fit_temperature(shy, truth), 0.5, delta=0.04)


class SavedResultTests(unittest.TestCase):
    def test_saved_analysis_agrees_with_the_saved_run(self):
        """No download or training: rebuild the test answers from src/run.json."""
        run = json.loads((a.ROOT / "src" / "run.json").read_text(encoding="utf8"))
        saved = json.loads(a.OUTPUT.read_text(encoding="utf8"))
        gold = np.array([run["labels"].index(c["gold"]) for c in run["cases"]])
        labels = np.array(
            [[run["labels"].index(v["label"]) for v in c["votes"]] for c in run["cases"]]
        )
        scores = np.array([[v["score"] for v in c["votes"]] for c in run["cases"]])
        for column, name in enumerate(run["models"]):
            errors = a.errors_by_coverage(scores[:, column], labels[:, column] == gold)
            self.assertEqual(errors.tolist(), saved["curves"][name])
        picks, confidence = a.committee_vote(labels, scores)
        errors = a.errors_by_coverage(confidence, picks == gold)
        self.assertEqual(errors.tolist(), saved["curves"][a.COMMITTEE])

    def test_drift_check_allows_noise_but_not_changes(self):
        self.assertEqual(a.differences({"x": [0.1, 2]}, {"x": [0.1001, 2]}), [])
        self.assertEqual(len(a.differences({"x": [0.1, 2]}, {"x": [0.2, 3]})), 2)


if __name__ == "__main__":
    unittest.main()
