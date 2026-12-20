# SPDX-License-Identifier: Apache-2.0
from pathlib import Path
import unittest
from unittest.mock import patch

import retirecheck


class RetireCheckTests(unittest.TestCase):
    def classify(self, outcomes):
        with patch("retirecheck.run_probe", side_effect=outcomes):
            return retirecheck.evaluate(["probe"], Path.cwd())["status"]

    def test_remove(self):
        self.assertEqual(self.classify([0, 0, 0, 0]), "review-removal")

    def test_keep(self):
        self.assertEqual(self.classify([0, 10, 0, 10]), "keep-workaround")

    def test_broken_baseline(self):
        self.assertEqual(self.classify([1, 0, 0, 0]), "inconclusive")

    def test_flaky(self):
        self.assertEqual(self.classify([0, 0, 0, 10]), "inconclusive")

    def test_timeout(self):
        self.assertEqual(self.classify([0, None, 0, 0]), "inconclusive")

    def test_unrelated_failure(self):
        self.assertEqual(self.classify([0, 1, 0, 1]), "inconclusive")
