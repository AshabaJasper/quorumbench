import unittest
from train import models, INTENTS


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
