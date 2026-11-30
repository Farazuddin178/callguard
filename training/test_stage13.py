import re
import unittest

from stage13 import classification_metrics, select_threshold
from stage13_bundle import CONFIG, data_splits
from stage13_data import near_duplicates, scenario, validation_partitions


class Stage13TrainingTest(unittest.TestCase):
    def test_precision_and_false_positive_constraints(self):
        probabilities = [0.1, 0.3, 0.85, 0.86, 0.94, 0.99]
        labels = [0, 0, 1, 0, 1, 1]
        threshold = select_threshold(probabilities, labels, 0.05, 0.95)
        results = classification_metrics(probabilities, labels, threshold)
        self.assertGreater(threshold, 0.86)
        self.assertLess(threshold, 0.94)
        self.assertEqual(results['scamRed'], 2)
        self.assertEqual(results['genuineRed'], 0)
        self.assertEqual(results['precision'], 1.0)

    def test_same_probability_does_not_separate_genuine_and_scam(self):
        self.assertEqual(select_threshold([0.7, 0.7], [1, 0], 0.05, 0.95), 1.0)

    def test_datasets_have_training_coverage_and_independent_validation(self):
        train, validation, held_out = data_splits()
        self.assertGreaterEqual(len(train), 10000)
        self.assertGreaterEqual(len(validation), 600)
        self.assertIn('stage13-asr', held_out)
        for label in ('scam', 'safe'):
            self.assertTrue(any(row['label'] == label and re.search('[A-Za-z]', row['text'])
                                and re.search('[\u0900-\u097f]', row['text']) for row in held_out['stage13-asr']))
        self.assertEqual({category for row in train if row['label'] == 'scam'
                          for category in row['categories']}, set(CONFIG['categories']))

    def test_validation_partitions_keep_all_scenario_views_together(self):
        _, validation, _ = data_splits()
        early, calibration, threshold = validation_partitions(validation)
        for part in (early, calibration, threshold):
            self.assertEqual(len(part), 228)
            self.assertEqual(sum(row['label'] == 'safe' for row in part), 114)
            self.assertEqual({scenario(row)[0] for row in part}, set(CONFIG['categories']))
        strata = [set(map(scenario, part)) for part in (early, calibration, threshold)]
        self.assertEqual(len(set.union(*strata)), sum(map(len, strata)))

    def test_leakage_check_detects_normalised_and_high_overlap_matches(self):
        sample = 'Take your bank card to the main bus terminal counter on Wednesday before the branch closes.'
        rows = [{'id': 'exact', 'text': sample.lower().replace('.', '')},
                {'id': 'near', 'text': sample.replace('main', 'local')},
                {'id': 'other', 'text': 'Packages come from the bookstall.'}]
        results = near_duplicates(rows, [{'id': 'held', 'text': sample}])
        self.assertEqual({(finding['row'], finding['exact']) for finding in results},
                         {('exact', True), ('near', False)})


if __name__ == '__main__':
    unittest.main()
