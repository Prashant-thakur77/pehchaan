# Real-user test: checklist (about 45 minutes)

One person whose speech is slurred (after a stroke, or with CP, Parkinson's or ALS), with their caregiver.
Laptop with Chrome, `docker compose up`, http://localhost:3000. A quiet room.

## 1. Consent (read aloud, before anything is recorded)

**हिंदी:**
"नमस्ते। हम पहचान नाम का एक ऐप बना रहे हैं, जो धीमी या अस्पष्ट बोली को समझना सीखता है। आज हम आपसे कुछ
रोज़ के वाक्य बोलने को कहेंगे। सिर्फ़ स्क्रीन और आवाज़ रिकॉर्ड होगी, आपका चेहरा नहीं (जब तक आप हाँ न कहें)।
आपका असली नाम कहीं नहीं लिखा जाएगा; हम आपको 'प्रतिभागी A' कहेंगे। रिकॉर्डिंग इसी लैपटॉप पर रहेगी और
कहीं भेजी नहीं जाएगी। आप जब चाहें रुक सकते हैं, बिना कोई कारण बताए। क्या आप तैयार हैं?"

**English:**
"Hello. We are building an app called Pehchaan that learns to understand slow or unclear speech. Today we will
ask you to say a few everyday phrases. Only the screen and the sound are recorded, not your face (unless you
agree). Your real name is not written anywhere; we will call you 'Participant A'. The recordings stay on this
laptop and are not sent anywhere. You can stop at any time without giving a reason. Are you ready?"

- [ ] Verbal consent given (note the time): ______
- [ ] Face on video? yes / no

## 2. Setup (15 minutes at most; they tire easily, the caregiver helps)
1. **Phrases** tab → "Start a new profile" (after "Save everything" if the demo voice is needed later).
2. Welcome: speaker `Participant A`, caregiver's first name.
3. Enrol by voice: haan ×3, nahi ×3, then the 6 most important phrases (paani, dard, bathroom, madad,
   beta ko bulao, theek hoon), 3 takes each. Their own sounds are fine ("apni awaaz" for any phrase).
4. Open the **Caregiver** tab on a phone or a second tab, so they can see an alert arrive.

## 3. The 20 attempts
Ask for the phrases in this order (mixed, so it is not always the same one), one at a time; the caregiver
says which one, the participant says it their way, and answers the read-back with their own haan / nahi:
paani, dard, theek, madad, bathroom, beta, paani, theek, dard, bathroom, madad, paani, beta, theek, dard,
paani, bathroom, madad, beta, theek.

Time each attempt from the moment they start speaking to the moment the sentence is spoken (phone stopwatch).

## 4. Tally sheet
| # | Phrase intended | Outcome | Seconds to understood | Notes |
|---|---|---|---|---|
| 1 | paani | | | |
| 2 | dard | | | |
| … | | | | |
| 20 | theek | | | |

Outcome is one of: `first_try` (understood on the first read-back) · `second_guess` (understood after a nahi
and the second guess) · `rejected` (it said "ek baar phir boliye") · `asked_again` (gave up, no action) ·
`wrong_action` (it spoke or alerted something they did not mean; must be 0).

Write down 2–3 things the participant or the caregiver said, word for word.

## 5. After the session
1. Copy the recordings out of the app and put them, plus the sheet, in `eval/private/participant_a/`
   (git-ignored; never commit them).
2. Write `eval/private/participant_a/tally.json`:
   ```json
   {"label": "Participant A", "condition": "as told by the caregiver, no medical details",
    "phrases_enrolled": 6,
    "attempts": [{"intended": "paani", "outcome": "first_try", "seconds": 6.5, "notes": ""}],
    "quotes": ["...", "..."]}
   ```
3. `python eval/real_user.py && python eval/report.py --write-docs` → the Proof screen, README and deck show
   the real table.

If nobody can be found by Monday noon, nothing is invented: the results keep the honest "not done yet" note.
