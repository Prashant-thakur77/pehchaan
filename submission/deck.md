# Pehchaan pitch deck (text for the slides)

Ten slides. Every slide is written in full sentences because the judges read the text. Result numbers come
only from `eval/results.json` (the block on slide 6 is printed by `python eval/report.py --write-docs`).

---

## Slide 1. Pehchaan: a voice key that learns your voice

Voice tech asks you to speak its way. Pehchaan learns yours.

Pehchaan lets a person whose speech has become slurred say their everyday needs in their own way of
speaking. It reads its guess back, waits for their own "haan", and only then speaks for them or calls their
caregiver.

Team: Soham Juneja and Prashant Thakur. Theme: Everyday access for all.

---

## Slide 2. The problem

After a stroke, or with cerebral palsy, Parkinson's or ALS, many people's speech becomes slurred
(dysarthria). Their family struggles to understand them, voice assistants do not understand them at all,
and their hands are often too weak or shaky to type or tap a picture board. Every need, from water to pain,
turns into guessing.

India had about 12.9 lakh new strokes in 2019 and about 96.5 lakh people living after a stroke (Lancet
study, reported by ThePrint). In a large UK cohort, about half of inpatient stroke survivors had dysarthria
(Mitchell et al., 2020). Commercial speech-to-text makes more than 49% word errors on severe dysarthric
speech (arXiv 2512.17474). India trains only about 2,500 audiology and speech-language graduates a year
(RCI, reported by Careers360), so most families get little therapy support.

---

## Slide 3. The solution

The person records each everyday phrase three times, by voice: "paani chahiye", "dard ho raha hai",
"bathroom jaana hai", or even their own non-word sound for it. From then on they just speak. Pehchaan
compares the sound only with their own recordings and reads its guess back: "Aapne kaha: mujhe paani
chahiye. Sahi hai?"

It acts only after their own spoken "haan", which is matched against their own recorded haan and nahi.
Then it says the full sentence aloud for the room, or, for urgent phrases, alerts the caregiver's phone and
escalates if nobody responds. If it is not sure it asks; if it does not know it says "ek baar phir boliye";
"galat tha" takes the last action back. It runs offline, with no taps needed from the speaker.

It speaks Hindi, Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada and English, and the recognition itself
has no language, so it also works for dialects and for a person's own sounds. It installs on a phone from
https://pehchaan.prashantthakur.dev like an app.

---

## Slide 4. How it decides (the engine panel)

Each recording becomes a sequence of WavLM speech frames, one every 20 milliseconds. Dynamic time warping
lines it up with each stored recording, so the same sound said slower, faster or with a pause still
matches. The app shows this for every match: the similarity picture with the alignment path, the distance
to every phrase, the cutoff beyond which it refuses, and how long each step took.

The decision has three outcomes. If the nearest phrase is too far away, it refuses. If two phrases are
close, it asks about both, one at a time. Otherwise it reads back the best one. In every case nothing
happens until the person's own haan.

---

## Slide 5. Who it is for and how many

The first users are Hindi-speaking stroke survivors who have gone home from hospital with slurred speech,
and the family member or nurse who looks after them. The same app serves people with cerebral palsy or
Parkinson's, and later their speech therapists, who can use the per-phrase recognition rates and the daily
log.

The scale comes from slide 2: tens of lakhs of people live after a stroke in India, and about half of
stroke inpatients have dysarthria. The tool needs only a laptop or phone browser that the family already
owns.

---

## Slide 6. Results

These numbers are printed by the evaluation scripts from one results file. There are two sets: our own test
voices (the table says plainly when they are synthetic stand-ins), and real recordings of people with
cerebral palsy or ALS from the TORGO database of dysarthric speech, scored the same way.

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

---

## Slide 7. What exists and why Pehchaan is different

Picture-based communication boards need tapping, which weak or shaky hands find hard. General speech
recognition is trained on typical speech and fails on dysarthric speech. India's top youth AI prize in 2026
went to a dysarthria device (Paraspeak, first at YUVAi), which shows how real the need is.

Pehchaan is different in four ways: it learns one person's own speech instead of expecting standard speech,
the whole flow including the yes/no confirmation is by voice, it never acts on a guess, and it is free and
offline on any laptop or phone browser.

---

## Slide 8. What it depends on, and the risks

It depends on nothing paid: an open speech model (WavLM) or plain MFCC features, dynamic time warping, the
browser's speech output with an offline Hindi voice as a fallback, and one Docker image.

The risks are real. Very severe or changing speech can drift away from the recordings. It does not help
with aphasia, where the problem is finding words. Setting up takes effort when someone tires quickly. Some
browsers have no Hindi voice.

Each risk has an answer in the product. The spoken-haan gate means a bad match costs a question, not a
wrong action, and a clip must contain voiced speech before it counts as a yes, so noise can never confirm
anything. Every confirmed use becomes a new recording, so the templates follow the voice as it changes.
Setup starts with the six most important phrases. Phrases that are often confused get a "record again"
badge. After three refusals in a row it calls the caregiver. An offline Hindi voice is built in.

---

## Slide 9. Launch plan

We will reach families through people they already trust: stroke-rehabilitation units, neurologists,
speech therapists and schools for children with cerebral palsy, with set-up done at discharge or during a
therapy session.

The first pilot runs for 4 weeks with 10 families at one rehabilitation unit. Its targets (targets, not
results) are: at least 80% of phrases recognised on the first try by week 2, zero wrong actions, a need
understood in under 15 seconds, and 7 of the 10 families still using it after 4 weeks.

After the pilot: a native Android app (today it installs from the browser), caregiver alerts on WhatsApp,
more Indian languages and a dashboard for therapists.

---

## Slide 10. Built by voice

The build instructions for Pehchaan were dictated with Wispr Flow. Team: Soham Juneja and Prashant Thakur.

Sources: ThePrint (Lancet stroke study); Mitchell et al. 2020 (Manchester); arXiv 2512.17474; Careers360
(RCI); Samsung Newsroom (Paraspeak at YUVAi); Kalkonde et al. 2022 (clok.uclan.ac.uk/38139), stroke
incidence of 108 to 172 per 100,000.
