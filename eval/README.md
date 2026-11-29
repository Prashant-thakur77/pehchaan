# Evaluation

Every number shown in the README, the deck, the video and the Proof screen comes from `eval/results.json`,
written by these scripts. Nothing is typed by hand.

## Data (never committed)
`eval/private/<speaker>/session1/<phrase id>/*.wav` (3 takes each, used for teaching) and
`eval/private/<speaker>/session2/<phrase id>/*.wav` (recorded at least an hour later, used only for testing).
Phrase ids are the app's (`paani`, `dard`, …, `sys-haan`, `sys-nahi`). Session-2 folders with any other name
are words that were never taught (for the reject test).

Record them in the app: **Debug → "Record for the demo and the evaluation" → For: Evaluation session**, then
`docker compose cp app:/data/recordings/eval/. eval/private/`.

Until real sessions exist, `python eval/make_synthetic_sessions.py` makes two **SYNTHETIC** speakers
(`synth-*`) from a local Hindi text-to-speech voice. Anything computed on them is labelled SYNTHETIC
everywhere it appears.

## Scripts (run in this order, or `bash eval/run_all.sh`)
| Script | What it does | Writes |
|---|---|---|
| `calibrate.py` | Sweeps the reject cutoff and the margin through the app's own rules, leave-one-speaker-out; allows only settings with ≤ 5% wrong actions and ≤ 5% confident wrong read-backs | `thresholds`, `calibration` |
| `heldout.py` | Teaches the app's Engine from session 1, tests session 2, simulates the voice flow with the speaker's own recorded haan / nahi; A/Bs that change one thing each; `--baseline` adds whisper-small (Hindi) on the same clips | `heldout` |
| `reject_tests.py` | 50 silence, 50 noise, every never-taught word: refused or not; and how often any of them (or another phrase, or the speaker's own nahi) is heard as "haan" | `reject` |
| `det.py` | False accepts / false rejects as the cutoff moves | `det` |
| `sweep.py` | Outcomes as the margin and the cutoff move | `sweep` |
| `real_user.py` | The real-user tally (`eval/private/participant_a/tally.json`) or the honest not-done note | `real_user` |
| `report.py` | Summary and the negative result (picked by the script), the README table; `--check` validates | `summary`, `negative_result` |

Outcomes per utterance: **correct** (right on the first read-back) · **correct after asking** (right after a
nahi and a second guess) · **asked again** (no action, asked to repeat) · **rejected** (refused at once) ·
**wrong action** (acted on a phrase the speaker did not mean). Each speaker is scored with thresholds fitted on
the other speakers, never on themselves.
