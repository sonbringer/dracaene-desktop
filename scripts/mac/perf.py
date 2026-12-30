"""Sample explicitly selected macOS processes. No app control or persistent logs."""
import argparse
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import time


def sample(tool, pids):
    output = subprocess.check_output([tool, *map(str, pids)], text=True)
    counters = {}
    for line in output.splitlines():
        pid, cpu, energy, memory, wakes, started = line.split()
        counters[int(pid)] = (float(cpu), float(energy), float(memory), int(wakes), int(started))
    return time.monotonic(), counters


def metrics(before, after):
    dt = after[0] - before[0]
    if before[1].keys() != after[1].keys() or any(
        row[-1] != before[1][pid][-1] for pid, row in after[1].items()
    ):
        raise RuntimeError('采样期间进程已更换')

    def rate(i):
        return sum(row[i] - before[1][pid][i] for pid, row in after[1].items()) / dt

    return dict(seconds=round(dt, 3), processes=len(after[1]),
                cpuPercent=round(rate(0) * 100, 2), energyCounterMilliwatts=round(rate(1) * 1000, 2),
                footprintMiB=round(sum(row[2] for row in after[1].values()), 2),
                wakeupsPerSecond=round(rate(3), 2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pid', type=int, nargs='+')
    parser.add_argument('--interval', type=float, default=5)
    parser.add_argument('--count', type=int, default=4)
    args = parser.parse_args()
    if not (0 < args.interval <= 3600 and 1 <= args.count <= 1000 and
            all(0 < p < 2**31 for p in args.pid) and len(set(args.pid)) == len(args.pid)):
        parser.error('请检查采样参数和进程编号')
    with TemporaryDirectory() as tmp:
        exe = Path(tmp) / 'counters'
        source = Path(__file__).with_name('counters.c')
        subprocess.run(['xcrun', 'clang', '-Wall', '-Werror', source, '-o', exe], check=True)
        previous = sample(exe, args.pid)
        for _ in range(args.count):
            time.sleep(args.interval)
            current = sample(exe, args.pid)
            print(json.dumps(metrics(previous, current)), flush=True)
            previous = current


if __name__ == '__main__':
    main()
