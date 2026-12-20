# SPDX-License-Identifier: Apache-2.0
"""Demo: an older export shipped totals as strings. The current one is fixed."""
import os
import sys

fixed = sys.argv[1] == "fixed"
amount = 80 if fixed else "80"
if os.environ["RETIRECHECK_WORKAROUND"] == "on":
    amount = int(amount)
if type(amount) is str and amount == "80":
    raise SystemExit(10)  # Only the known old behavior maps to 10.
raise SystemExit(0 if type(amount) is int and amount == 80 else 1)
