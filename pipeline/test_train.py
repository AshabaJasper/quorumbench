import unittest
from train import models, INTENTS, disjoint_training


class TrainingTests(unittest.TestCase):
    def test_vote_normalisation(self):
        for model in models().values():
            model.fit(
                ["slow transfer", "transfer failed"] * 3, ["Timing", "Failed"] * 3
            )
            scores = model.predict_proba(["transfer failed"])[0]
            self.assertAlmostEqual(sum(scores), 1)
            self.assertEqual(model.classes_[scores.argmax()], "Failed")

    def test_label_aliases(self):
        self.assertEqual(len(set(INTENTS.values())), len(INTENTS))

    def test_cross_split_overlap_ignores_spacing_case_and_label(self):
        test = [(7, "Has it arrived?", "Missing")]
        train = [(1, "HAS it arrived ?", "Timing"), (2, "Has it failed?", "Failed")]
        self.assertEqual(disjoint_training(train, test), [train[1]])
        self.assertEqual(len(test), 1)
