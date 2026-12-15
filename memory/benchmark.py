import argparse
import csv
import hashlib
from pathlib import Path
from random import Random
import subprocess
import sys
from tempfile import TemporaryDirectory


ROOT = Path(__file__).resolve().parents[1]
SIZES = {"detect": 8, "face": 24, "speech": 48, "language": 64, "tts": 16, "pose": 32}
SCENES = {
    "focus": ["detect", "face", "speech", "language", "tts"],
    "posture": ["detect", "pose", "tts"],
    "stretch": ["pose", "tts", "pose"],
    "water": ["detect", "tts"],
    "ready": ["detect"],
    "schedule": ["tts"],
    "voice": ["speech", "tts"],
}
COLUMNS = (
    "trial order seed trace_id budget_MiB policy requests total_ms p99_request_ms "
    "prefetch_ms peak_mapped_MiB mean_mapped_MiB mapping_hits minor_faults major_faults predictions "
    "correct prefetches unused_prefetches hint_errors sampled_rss_KiB sampled_pss_KiB "
    "sampled_mincore_KiB"
).split()


def make_trace(args):
    if args.trace:
        sys.path.insert(0, str(ROOT))
        from robot.replay import load_events

        events = load_events(args.trace) * args.cycles
    else:
        rng = Random(args.seed)
        events = rng.choices(["focus", "posture", "stretch", "water"], [6, 2, 1, 1], k=args.cycles)
    return " ".join(token for event in events for token in ["@" + event, *SCENES[event]])


def prepare(folder):
    binary = folder / "trial"
    source = ROOT / "memory" / "trial.cpp"
    subprocess.run(["g++", "-std=c++17", "-Wall", "-Wextra", "-O2", source, "-o", binary], check=True)
    for index, (name, size) in enumerate(SIZES.items(), 1):
        block = bytes([index]) * (1024 * 1024)
        with (folder / name).open("wb") as model:
            for _ in range(size):
                model.write(block)
    return binary


def run(binary, policy, budget, trace, mode):
    result = subprocess.run(
        [binary, policy, str(budget), mode],
        input=trace, text=True, cwd=binary.parent, check=True, stdout=subprocess.PIPE,
    )
    return result.stdout.strip().split(",")


def benchmark(args):
    trace = make_trace(args)
    digest = hashlib.sha256(trace.encode()).hexdigest()[:12]
    rng = Random(args.seed)
    with TemporaryDirectory() as directory:
        binary = prepare(Path(directory))
        for trial in range(1, args.repeats + 1):
            policies = ["on_demand", "lru", "context", "adaptive"]
            rng.shuffle(policies)
            for order, policy in enumerate(policies, 1):
                timing = run(binary, policy, args.budget, trace, "timing")
                memory = run(binary, policy, args.budget, trace, "sample")
                if timing.pop() != memory.pop():
                    raise RuntimeError("측정 간 페이지 접근 결과가 다릅니다.")
                yield [trial, order, args.seed, digest, args.budget, policy, *timing, *memory]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--budget", type=int, default=112)
    parser.add_argument("--cycles", type=int, default=20)
    parser.add_argument("--repeats", type=int, default=3)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--trace", type=Path)
    parser.add_argument("--output", type=Path, default=Path("results.csv"))
    args = parser.parse_args()
    if args.budget < max(SIZES.values()) or min(args.cycles, args.repeats) < 1:
        parser.error("budget은 64 이상, cycles와 repeats는 1 이상이어야 합니다.")
    if args.trace and args.trace.resolve() == args.output.resolve():
        parser.error("입력과 출력 경로가 같습니다.")
    rows = list(benchmark(args))
    with args.output.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file, lineterminator="\n")
        writer.writerow(COLUMNS)
        writer.writerows(rows)


if __name__ == "__main__":
    main()
