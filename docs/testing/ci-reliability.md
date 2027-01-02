# Why pull requests failed in CI, and what prevents it

Studied on 2027-01-01 with the results of every CI run since M0: 24 pull requests, 76 runs of the CI workflow.

- 11 of 24 pull requests passed completely in their first run.
- 20 of 76 runs had a failed job at the first attempt. Each is counted once below, under its main cause.
- Most other red marks were runs cancelled by a newer push.

| Failed runs | Cause | Prevention |
|---|---|---|
| 7 | Only Safari's engine (WebKit) failed: layout, error text, radio buttons, offline play. It could not run on the development computer | The pre-push hook runs WebKit |
| 6 | The machines of CI are slow: 2 unit tests hit Vitest's limit of 5 s, 4 browser tests depended on the speed of the ride | Longer limits, two machines per Chromium setup, the rules below |
| 3 | Firefox refused to start WebGL | Test helpers load the game again; see below |
| 2 | CI had no display or no sound device | Fixed earlier |
| 1 | The menu did not fit with the wide fonts of CI | Fixed earlier |
| 1 | Lint | Both hooks |

Apart from these, downloading system packages took over 10 minutes twice (normally less than one), and iOS jobs were often cancelled; see
below. Later the same day the sound server alone took 9 minutes. Both downloads now have a time limit and one more try.

## Firefox sometimes refuses WebGL

Without a GPU, Firefox now and then reports `WebGL creation failed: Exhausted GL driver options
(FEATURE_FAILURE_WEBGL_EXHAUSTED_DRIVERS)`. The traces of all three failures contain it. In two of them the graphics did not come back in "continues the same
session after graphics are lost and restored"; in the third the game could not start. Why Firefox does it is unknown. It did not happen in 32 tries on the development computer, even on a single core.

`expectPlaying` in `tests/e2e/helpers.ts` loads the page again, at most twice, and only after this exact message. Any other error fails at once, and so does a third refusal. Each
case prints "Firefox refused graphics in …" in the log. There are no general retries, because they would hide real defects.

## Cancelled iOS jobs

Six iOS jobs ended after exactly 15 minutes without running a single step. GitHub's note on each says "The job was not acquired by Runner of type
hosted even after multiple attempts": there was no free `xcode-27` machine. It looked like a frozen simulator, because GitHub keeps no log
of such a job. The jobs now use the regular `macos-26` machines with Xcode 26, which the App Store accepts too.

Good starts took up to 98 s to boot, 202 s to install, 120 s to launch and 76 s for a screenshot, so the limits per step cannot be much shorter.

## Rules for browser tests

- Put the rider right in front of whatever the test is about. Do not wait for a chance meeting.
- Wait for a state of the game, never for an amount of time.
- Anything that must happen within a second of game time has to come from the page itself, like the second press in `landTrick`.
- Anything that is visible only for some seconds has to be noticed by the page itself, with `page.waitForFunction`. In CI the game can run at a
  sixth of its speed, and each question from the test can take a second. Two more questions in `openGame` were enough to make the test of the speech
  bubbles miss them in 6 of 10 runs.
- Try a new or changed test repeatedly on two cores, which comes closest to CI (Linux):

  ```sh
  taskset -c 0,1 npx playwright test map.spec.ts:194 --project=desktop-chromium --repeat-each=5 --workers=2
  ```
