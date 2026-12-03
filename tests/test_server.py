import sys
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
import antigravity_accounts as app


class TestHelpers(unittest.TestCase):
    def test_level_for_used(self):
        self.assertEqual(app.level_for_used(0), "good")
        self.assertEqual(app.level_for_used(69), "good")
        self.assertEqual(app.level_for_used(70), "warn")
        self.assertEqual(app.level_for_used(89), "warn")
        self.assertEqual(app.level_for_used(90), "bad")
        self.assertEqual(app.level_for_used(100), "bad")

    def test_build_window_converts_remaining_to_used(self):
        now = time.time()
        w = app.build_window({"remaining_percent": 88, "resets_at": "2099-01-01T00:00:00Z"}, "Session", now)
        self.assertEqual(w["pct"], 12)
        self.assertEqual(w["level"], "good")
        self.assertTrue(w["caption"].startswith("Resets "))

    def test_build_window_full(self):
        now = time.time()
        w = app.build_window({"remaining_percent": 0, "resets_at": "2099-01-01T00:00:00Z"}, "Week", now)
        self.assertEqual(w["pct"], 100)
        self.assertEqual(w["level"], "bad")
        self.assertTrue(w["caption"].startswith("Full until"))

    def test_account_status_line(self):
        self.assertEqual(app.account_status_line({"pct": 10}, {"pct": 20}, True)[1], "bad")
        self.assertEqual(app.account_status_line({"pct": 0}, {"pct": 0}, False), ("Fresh: all available", "good"))
        self.assertEqual(app.account_status_line({"pct": 40}, {"pct": 20}, False), ("Room left", "good"))
        self.assertEqual(app.account_status_line({"pct": 75}, {"pct": 20}, False), ("Getting full", "warn"))
        self.assertEqual(app.account_status_line({"pct": 95}, {"pct": 20}, False), ("Almost full", "bad"))

    def test_display_name(self):
        self.assertEqual(app.display_name({"alias": "work", "email": "u@example.com"}), "work")
        self.assertEqual(app.display_name({"alias": "", "email": "alice@example.com"}), "alice")
        self.assertEqual(app.display_name({}), "Account")

    def test_fmt_duration(self):
        self.assertEqual(app.fmt_duration(45), "1m")
        self.assertEqual(app.fmt_duration(3700), "1h 1m")
        self.assertEqual(app.fmt_duration(90000), "1d 1h")


if __name__ == "__main__":
    unittest.main()
