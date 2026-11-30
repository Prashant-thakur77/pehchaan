# Pehchaan · पहचान

**Voice tech asks you to speak its way. Pehchaan learns yours.**

Pehchaan is a personal voice key for people whose speech has become slurred or hard to understand
(dysarthria): after a stroke, or with cerebral palsy, Parkinson's or ALS. It learns **this person's own way**
of saying a few everyday phrases (even their own non-word sounds), reads its guess back in a clear voice,
and acts **only after their own spoken "haan"**. Urgent needs reach a caregiver's screen and escalate if
nobody responds. Fully offline, no API keys.

**Watch the 3-minute demo: https://youtu.be/IDUWEsl9bqA**

**Try it now: https://pehchaan.prashantthakur.dev** (the website; the app itself is at
https://pehchaan.prashantthakur.dev/app and works on a phone: use "Add to Home screen" to install it like an
app). Hindi, Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada and English, with English always shown
below. Recognition itself has no language: it compares the person's sounds with their own recordings.

![The Talk flow with no microphone: a recorded sample is matched, read back, confirmed with a recorded haan and spoken](docs/img/talk-flow.gif)

## Run it

```bash
docker compose up --build
```

Open **http://localhost:3000** for the website, or **http://localhost:3000/app** for the app. No keys, no
`.env`. The first build downloads the speech model into the
image (about 2 GB in total); after that it runs with no network at all.

- The bundled demo profile loads on first start, so the **"Demo: recorded samples"** buttons on the Talk
  screen run the whole flow (match → read-back → confirm → speak → caregiver alert) **without a microphone**.
- Browsers only allow the microphone on `http://localhost` or `https://`. On a remote machine, use the
  recorded samples or the live link, https://pehchaan.prashantthakur.dev.
- Open **Caregiver** (`/app/caregiver`) in a second tab (or on a phone on the same Wi-Fi) to see alerts arrive.

| Option | Command |
|---|---|
| Light mode (MFCC features, no neural model) | `FEATURES=mfcc docker compose up --build` |
| Also show what a normal voice assistant hears | `COMPARE_ASR=1 docker compose up --build` |
| Browser voice only (no server Hindi voice in the image) | `TTS=browser docker compose up --build` |
| Start from fresh data | `docker compose down -v && docker compose up --build` |

**About the demo voice:** the bundled demo profile is currently a **synthetic voice** (a local Hindi
text-to-speech voice, slowed and muffled), marked as such in the app. It is replaced by a team member's
recordings; real-user results are reported separately below.

## The problem

- India had about **12.9 lakh new strokes in 2019** and about **96.5 lakh people living after one**
  (Lancet study, reported by ThePrint).
- About **half of inpatient stroke survivors had dysarthria** in a large UK cohort (Mitchell et al., 2020).
- Commercial speech-to-text makes **over 49% word errors on severe dysarthric speech** (arXiv 2512.17474).
  Their hands are often too weak to type or tap, so every need becomes guessing.

## How it works

1. **Teach (by voice):** the person says each phrase 3 times. haan and nahi are taught first; they are the
   person's own yes and no.
2. **Listen:** the browser records with a voice-activity detector that follows the room's own loudness and
   sends a 16 kHz WAV.
3. **Match:** the clip becomes a sequence of WavLM frames (or MFCCs in light mode) and is compared with only
   this person's recordings by dynamic time warping, so a slower or longer version of the same sound still
   matches.
4. **Decide:** if nothing is close enough it refuses ("ek baar phir boliye"); otherwise it reads back its
   best guess: *"Aapne kaha: mujhe paani chahiye. Sahi hai?"*
5. **Confirm:** the answer is compared with the person's own recorded haan and nahi. Only a haan acts; a
   nahi moves to the second guess; silence does nothing.
6. **Act:** the sentence is spoken aloud for the room; urgent phrases alert the caregiver. "galat tha" right
   after takes it back.

Why template matching instead of speech recognition: general recognisers are trained on typical speech and
fail on dysarthric speech; comparing with the person's own recordings works for any language, dialect or
personal sound, and needs no internet. The **"Under the hood"** panel shows every match: the waveform,
the similarity picture with the alignment path, the distance to every phrase against the cutoff, and the
timings.

![The read-back question and the engine panel for one match](docs/img/talk-ask.png)

![The caregiver screen: an urgent alert](docs/img/caregiver.png)

## The app and the website

- **Diya**, the lamp-flame character at the top of every screen, shows what the app is doing without words:
  listening, thinking, asking, happy, or asleep on a calm caregiver screen.
- **First run** is four short slides where Diya introduces herself (with a language choice), then the
  person's name and the teaching starts by voice.
- **My lamps:** a clay lamp lights for milestones such as yes and no taught, the first phrase learned, or ten
  times understood. Missing a day never puts a lamp out. The count is kept on the device only (dates and a
  number, never audio or words).
- **Caregiver screen:** "All calm" with a sleeping Diya when nothing is open; urgent alerts come first, ring,
  send a phone notification when the screen is in the background, and escalate if nobody responds.
- **Bigger text** is one switch in Settings.
- **The website** has a home page plus How it works, Safety, Results, For families and Questions pages, in a
  day look (cream paper) and a night look that follow the device and can be switched. It shows the flow
  playing in a phone, a kolam (one line drawn around dots) that you can drag along to see how two recordings
  of the same word are lined up, real app screens, results from `eval/results.json` and a QR code.

![The website](docs/img/website.png)

## Results

Numbers below are printed by `python eval/report.py` from `eval/results.json` (see `eval/README.md`);
nothing here is typed by hand. There are two separate sets: the team's own test voices (synthetic stand-ins
until the recordings are made), and real recordings of people with dysarthria from the TORGO database
(English single words), reported on their own.

<!-- results:start -->
> **SYNTHETIC stand-in data.** These numbers come from speakers made with a local Hindi text-to-speech voice (slowed, muffled, made irregular). They test the pipeline only and are not results on real slurred speech. Real recordings replace them.

| Held-out test (session 2, never used for teaching) | Pehchaan |
|---|---|
| Clips | 44 from 2 speaker(s) |
| Right phrase ranked first | 100% |
| Understood (acted after the speaker's own haan) | 95% |
| … on the first question | 95% |
| … after asking about a second guess | 0% |
| Asked to repeat (no action) | 0% |
| Refused at once | 5% |
| **Wrong actions** | **0%** |
| Normal voice assistant (whisper-small, Hindi), same clips | 14% |
| Silence and noise refused | 100% |
| Never-taught words refused | 95% |
| Not-haan clips heard as haan | 0 of 268 |
| Median time per match (features + DTW) | 170 ms (wavlm) |
| /api/match round trip on a laptop CPU, 50 requests | p50 117 ms, p95 147 ms (target ≤ 700 ms) |

| One change at a time | Ranked first | Understood | Wrong actions |
|---|---|---|---|
| none (the app's default) | 100% | 95% | 0% |
| features: mfcc instead of wavlm | 100% | 50% | 0% |
| phrase score: mean of best 2 instead of min | 100% | 93% | 0% |
| no synthetic speed/noise templates | 100% | 50% | 0% |
| 2 takes per phrase instead of 3 | 100% | 100% | 0% |
| 1 take per phrase instead of 3 | 100% | 100% | 0% |

**Negative result:** features: mfcc instead of wavlm: understood falls from 95% to 50% (n=44). The light MFCC option does not carry its thresholds across voices: fitted on the other speaker, it understood 0% for synth-pratham.

**Real dysarthric speech** (7 people with cerebral palsy or ALS from the TORGO database; English single words, so not the app's Hindi phrases; taught from 2–3 of their own recordings per word, tested on later ones; each person scored with thresholds fitted on the others; the confirm step uses their own recorded yes / no)

| Held-out (TORGO) | Pehchaan |
|---|---|
| Clips | 62 |
| Right word ranked first | 84% |
| Understood (acted after their own yes) | 74% |
| **Wrong actions** | **0%** |
| Normal voice assistant (whisper-small, English), same clips | 21% |
| Never-taught words refused | 16% |
| Silence and noise refused | 100% |
| Per person, understood | F03 78%, F04 89%, M01 57%, M02 0%, M03 88%, M04 92%, M05 100% |

**Negative result (TORGO):** for M02, Pehchaan understood 0% of 8 held-out clips; the thresholds fitted on the other people did not fit this voice.

**Real-user test:** Not done yet. So far Pehchaan has been tested on synthetic stand-in speech and on recordings of people with dysarthria from the TORGO database, not live with a user; a real-user pilot is planned (eval/real_user_checklist.md).
<!-- results:end -->

## Safety

- **Never acts on a guess.** Speaking a sentence, logging it and alerting the caregiver all need the
  person's own spoken haan for that exact phrase. The server enforces it too: `/api/confirm` hands out a
  one-time token only for a haan, and `/api/events` refuses without it. Tests replay thousands of random
  event sequences to prove no action happens without haan.
- **Asks when unsure, refuses when it does not know,** and calls the caregiver after 3 refusals in a row.
- **Take it back:** "galat tha" (or nahi) within 5 seconds cancels the event and the caregiver's alert.
- **Alerts are stored before they are pushed,** replayed when a caregiver screen reconnects, acknowledged
  once (first tap wins), and escalated to a full-screen alarm if nobody responds in 20 seconds.
- **Noise is never a yes:** a clip must contain voiced speech (a pitch) before it is matched or taken as an
  answer, so a fan, hiss or traffic noise can't confirm anything.
- **Private and offline:** audio never leaves the machine; the attempt log keeps no audio.

## Architecture

One container, one port. FastAPI serves the API, the caregiver WebSocket and the built React app.

```mermaid
flowchart LR
  mic[Browser mic<br/>VAD recorder] -->|16 kHz WAV| match[/api/match/]
  demo[Demo samples] -->|same WAV path| match
  match --> eng[Engine<br/>WavLM or MFCC + DTW<br/>own templates only]
  eng -->|read-back| talk[Talk loop<br/>talk/machine.ts]
  talk -->|own haan / nahi| confirm[/api/confirm/]
  confirm -->|one-time token| events[/api/events/]
  events --> db[(SQLite)]
  events --> alerts[Alerts<br/>store, push, escalate]
  alerts -->|WebSocket| cg[Caregiver screen]
```

```
backend/app/      FastAPI app: engine/ (features, dtw, templates, decide, calibrate, augment),
                  routers/, alerts.py, db.py, seed.py
backend/seed/     bundled demo profile (seed.json + WAVs)
frontend/src/     React app: talk/ (voice loop reducer), enroll/, audio/ (recorder, VAD, TTS,
                  playback), screens/, components/, i18n/ (Hindi + English)
eval/             evaluation scripts and results.json (recordings stay in eval/private, never committed)
scripts/check.sh  the full check: tests, lint, Docker, end-to-end, rules, offline run
```

## Built by voice

The build instructions for this app were dictated with Wispr Flow.

## Limits and what's next

- Very severe or changing speech needs re-recording; the Phrases screen flags phrases to record again.
- It recognises a fixed set of phrases; it does not help with aphasia (finding words).
- The interface translations into Bengali, Marathi, Telugu, Tamil, Gujarati and Kannada still need review by
  native speakers.
- Next: a native Android app, WhatsApp caregiver alerts, more Indian languages, a therapist dashboard.

## Team

Soham Juneja, Prashant Thakur.
