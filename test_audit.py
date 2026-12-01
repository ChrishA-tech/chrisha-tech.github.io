import json
import unittest
from pathlib import Path

import numpy as np

from audit import equal_tie_selection


class AuditTests(unittest.TestCase):
    def test_ties_are_fractional_and_fill_capacity(self):
        observed = equal_tie_selection(np.array([.8, .5, .5, .1]), 2)
        np.testing.assert_allclose(observed, [1, .5, .5, 0])

    def test_published_metrics_reconcile(self):
        data = json.loads(Path(__file__).with_name('results.json').read_text())
        audit = data['audit']
        self.assertLess(audit['train_to'], audit['test_from'])
        self.assertEqual(audit['raw_rows'], audit['train_rows'] + audit['test_rows'] +
                         audit['excluded_missing_date_or_label_or_id'])
        for row in data['ranking'].values():
            self.assertAlmostEqual(row['slots'], row['attendees_selected'] + row['no_shows_selected'])
            self.assertAlmostEqual(row['precision'], row['attendees_selected'] / row['slots'])
