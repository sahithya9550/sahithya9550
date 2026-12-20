# SPDX-License-Identifier: Apache-2.0
"""Warn when the same trusted test consistently passes without a workaround."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys

KNOWN_BUG = 10
FLAG = "RETIRECHECK_WORKAROUND"


def run_probe(command, folder, enabled, timeout):
    """Run one caller-supplied trusted local test without retaining its output."""
    env = {**os.environ, FLAG: "on" if enabled else "off"}
    try:
        return subprocess.run(
            command, cwd=folder, env=env, shell=False, check=False,
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL, timeout=timeout,
        ).returncode
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None


def evaluate(command, folder, timeout=10, rounds=2):
    with_fix, without_fix = [], []
    for _ in range(rounds):
        with_fix.append(run_probe(command, folder, True, timeout))
        without_fix.append(run_probe(command, folder, False, timeout))
    if not all(code == 0 for code in with_fix):
        status = "inconclusive"
    elif all(code == 0 for code in without_fix):
        status = "review-removal"
    elif all(code == KNOWN_BUG for code in without_fix):
        status = "keep-workaround"
    else:
        status = "inconclusive"
    return {"status": status, "with_workaround": with_fix, "without_workaround": without_fix}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path, help="Trusted local JSON file describing a test")
    args = parser.parse_args(argv)
    try:
        manifest = args.manifest.resolve()
        config = json.loads(manifest.read_text(encoding="utf-8"))
        if not isinstance(config, dict):
            raise ValueError("manifest must be a JSON object")
        command = config.get("command")
        timeout = config.get("timeout_seconds", 10)
        name = config.get("name", "workaround")
        if not isinstance(command, list) or not command or not all(
            isinstance(token, str) and token.strip() and chr(0) not in token for token in command
        ):
            raise ValueError("command must be an array of nonblank argument strings")
        if type(timeout) is not int or not 1 <= timeout <= 60:
            raise ValueError("timeout_seconds must be a whole number from 1 to 60")
        if not isinstance(name, str) or not name.strip():
            raise ValueError("name must be nonblank text")
    except (OSError, ValueError) as exc:
        print(f"Invalid manifest: {exc}", file=sys.stderr)
        return 2
    result = evaluate(command, manifest.parent, timeout)
    print(json.dumps({"name": name, **result}, indent=2))
    return 2 if result["status"] == "inconclusive" else 0


if __name__ == "__main__":
    raise SystemExit(main())
