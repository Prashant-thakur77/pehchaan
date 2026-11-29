# Demo video script (2:45, hard limit 3:00)

Unlisted on YouTube. Hindi and English mixed is fine. The voice-over below is short on purpose: the
product talks a lot on its own, and its lines should be heard clearly.

Numbers are never spoken from memory. The Proof shot shows the screen itself, so whatever
`eval/results.json` says at recording time is what the viewer sees. If the results are still the synthetic
stand-in, the shot must include the yellow "synthetic" note at the top of the Proof screen.

## Timeline

| Time | On screen | Voice-over |
|---|---|---|
| 0:00–0:15 | Split screen. Left: a phone voice assistant gets a slurred "paani chahiye" wrong. Right: Pehchaan's engine panel lights up for the same sound and reads it back correctly. | "When speech changes after a stroke, the family can't understand, and neither can voice assistants." |
| 0:15–0:40 | Teach screen, speaker and caregiver together. "Namaste. Pehle haan aur nahi sikhaate hain." Three takes of haan, three of nahi, then "paani chahiye" three times. The take dots fill; "Seekh liya" and the self-recognition badge appear. | "Pehchaan learns this person's own way of saying a few phrases. Setup is by voice, three takes each." |
| 0:40–1:05 | Talk screen. The speaker says "paani chahiye". Circle turns yellow, then blue: "Aapne kaha: mujhe paani chahiye. Sahi hai?" The speaker says "haan". The big sentence appears and is spoken aloud. | "No taps. It only acts after their own haan." |
| 1:05–1:30 | "dard ho raha hai" plus haan. Cut to the caregiver's phone: red alert with sound. Do not tap; after 20 seconds the full red escalation screen appears; then tap "Ho gaya". | "Urgent needs go to the caregiver. If nobody responds, it escalates." |
| 1:30–1:40 | Five seconds on the engine panel for that match: similarity picture with the path, distance bars, cutoff line, timing. If built with COMPARE_ASR=1, the line "Aam voice assistant ne suna: ..." | "Every match is shown: which recording it lined up with, and how close." |
| 1:40–2:00 | Three quick cases. A nahi: it asks about the second guess. A sound it was never taught: "Maaf kijiye, ek baar phir boliye." Right after a sentence, "galat tha": "Theek hai, radd kar diya", and the caregiver's alert turns grey. | "When it isn't sure, it asks. When it doesn't know, it says so. And you can take it back." |
| 2:00–2:25 | Proof screen, scrolled slowly: per-speaker chart against the normal assistant, the outcome bars with wrong actions, the reject tests, the real-user table (or its honest note), the negative result. | "These numbers come from held-out recordings and one results file. We also publish what didn't work." |
| 2:25–2:45 | Terminal: `docker compose up --build`, then the app opening at localhost:3000 with the network off. Two Wispr Flow screenshots. End card with the pitch line. | "Offline, private, one command. Built by voice with Wispr Flow. Voice tech asks you to speak its way. Pehchaan learns yours." |

## Capture list

1. A phone voice assistant mishearing a slurred phrase (screen recording of the phone; no faces needed).
2. Teach screen, full enrolment of haan, nahi and one phrase, at 1440 px, with the browser's sound recorded.
3. Talk screen at 1440 px: paani + haan; dard + haan; nahi to a second guess; an untaught sound; galat tha.
4. Caregiver screen on a phone (or a 390 px browser window): the red alert, 20 s with no tap, escalation, "Ho gaya", and the grey retracted alert.
5. Engine panel close-up for one match (and the normal-assistant line if COMPARE_ASR=1 is running).
6. Proof screen, full page, scrolled.
7. Terminal with `docker compose up --build`, then Wi-Fi turned off and the app still working.
8. Two screenshots of dictating with Wispr Flow.
9. End card: "Pehchaan · पहचान. Voice tech asks you to speak its way. Pehchaan learns yours." and the GitHub link.

## Checks before uploading

- Duration on YouTube is 3:00 or less (aim for 2:45).
- Visibility is unlisted, and it plays in an incognito window.
- If a real person appears, their consent covers the video; otherwise show only the screen and hands.
