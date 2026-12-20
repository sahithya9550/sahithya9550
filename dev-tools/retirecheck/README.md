# RetireCheck

**Know when to revisit a temporary workaround.** Run the same trusted behavior check twice with the workaround on and twice with it off. If it consistently passes both ways, RetireCheck flags it for human review. It never removes code.

## Install and try it

Requires Python 3.10+. In a source checkout, install with `python -m pip install .`, or install a downloaded wheel with `python -m pip install ./retirecheck_preview-0.1.0-py3-none-any.whl`.

From the source checkout, try the examples:

~~~sh
retirecheck examples/python-old.json
retirecheck examples/python-fixed.json
node --version
retirecheck examples/node-fixed.json
~~~

The old example reports **keep-workaround** because an older export still produces a string where a number is required. The two fixed examples report **review-removal**. Node is only needed for the JavaScript example. On Windows, use `py` instead of `python3`, and change the Python command in the JSON examples to `py` if needed. Use the source examples or put your own test command and arguments in a trusted manifest.

## Use your own test

Write a probe in any language runnable on your machine. Read `RETIRECHECK_WORKAROUND` to enable or bypass a workaround **only in the test**. Return exit code 0 on pass, 10 only when the exact historical bug reappears, and another code for anything else. Create a JSON manifest with a `name` and a `command` argument array. The command runs from the manifest directory. Use only trusted test commands with isolated test data; they run as your user, not in a sandbox. Do not point this at production. The tool itself does not use the network or retain the command's output. The caller's test can still have side effects; make your probe read-only or use a disposable fixture.

Broken, mixed, or timed-out checks report **inconclusive** (process exit 2). Both conclusive results exit 0, so an available cleanup doesn't break CI by default. A pass is evidence for the behavior tested, not proof removal is safe everywhere.

## Build and test

Run `python -m pip install build`, then `python -m build` to produce a wheel and source distribution. Run `python -m unittest discover -s tests -v` to check behavior. See the [project source](https://github.com/sahithya9550/sahithya9550/tree/main/dev-tools/retirecheck) and [Apache 2.0 license](LICENSE).
