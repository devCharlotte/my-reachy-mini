import argparse
import json
from pathlib import Path


GESTURES = {
    "posture": (0, 6, 12),
    "stretch": (10, 0, 24),
    "water": (3, -5, 16),
    "schedule": (4, 4, 22),
    "focus": (2, 0, 10),
    "ready": (0, 0, 0),
    "voice": (0, -4, 15),
}


def load_events(path):
    events = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(events, list) or not 1 <= len(events) <= 500:
        raise ValueError("동작 1~500개를 담은 JSON 배열이 필요합니다.")
    if any(not isinstance(event, str) or event not in GESTURES for event in events):
        raise ValueError("알 수 없는 동작이 포함되어 있습니다.")
    return events


def play(mini, pose, events):
    from math import radians

    for event in events:
        height, roll, angle = GESTURES[event]
        mini.goto_target(
            head=pose(z=height, roll=roll, mm=True, degrees=True),
            antennas=[radians(angle), -radians(angle)],
            duration=0.9,
        )
        mini.goto_target(head=pose(), antennas=[0.0, 0.0], duration=0.9)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("trace", type=Path)
    parser.add_argument("--local-daemon", action="store_true")
    args = parser.parse_args()
    events = load_events(args.trace)
    if not args.local_daemon:
        for event in events:
            height, roll, angle = GESTURES[event]
            print(f"{event:10} z={height} mm  roll={roll}°  antennas=({angle}°, {-angle}°)")
        return

    from reachy_mini import ReachyMini
    from reachy_mini.utils import create_head_pose

    with ReachyMini(connection_mode="localhost_only", media_backend="no_media") as mini:
        play(mini, create_head_pose, events)


if __name__ == "__main__":
    main()
