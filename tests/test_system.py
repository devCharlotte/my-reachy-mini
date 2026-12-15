import csv
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import Mock

from robot.replay import load_events, play


class SystemTest(unittest.TestCase):
    def test_replay(self):
        robot = Mock()
        events = load_events("robot/sample.json")
        play(robot, lambda **kwargs: kwargs, events)
        self.assertEqual(robot.goto_target.call_count, 2 * len(events))
        self.assertEqual(robot.goto_target.call_args.kwargs["antennas"], [0, 0])

    def test_invalid_event(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "events.json"
            path.write_text(json.dumps(["unknown"]))
            with self.assertRaises(ValueError):
                load_events(path)

    def test_policies(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "trial.csv"
            subprocess.run([
                sys.executable, "-B", "memory/benchmark.py", "--budget", "64",
                "--repeats", "1", "--cycles", "1", "--trace", "robot/sample.json",
                "--output", str(output),
            ], check=True)
            with output.open() as file:
                rows = list(csv.DictReader(file))
            self.assertEqual(len({r["trace_id"] for r in rows}), 1)
            self.assertEqual({r["policy"] for r in rows}, {"adaptive", "context", "lru", "on_demand"})
            for row in rows:
                self.assertLessEqual(int(row["peak_mapped_MiB"]), 64)
                self.assertLessEqual(float(row["mean_mapped_MiB"]), float(row["peak_mapped_MiB"]))
                self.assertGreaterEqual(float(row["total_ms"]), float(row["prefetch_ms"]))
                self.assertLessEqual(int(row["unused_prefetches"]), int(row["prefetches"]))
                self.assertGreater(int(row["sampled_rss_KiB"]), 0)
                self.assertEqual(int(row["requests"]), 15)


if __name__ == "__main__":
    unittest.main()
