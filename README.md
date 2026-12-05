# Dawai Bolti Hai

Voice-first medicine companion for elderly people. The app speaks in Hindi, listens to the answer, and keeps the family updated. Built for the Scaler × Wispr Flow hackathon (Round 2) by Team Bob The Builder.

## The problem

Elderly people often miss their medicines. Phone reminders are easy to ignore, and most health apps expect the user to read small text and tap tiny buttons.

## The solution

An app that talks first. It speaks the reminder aloud in Hindi, listens to a simple "haan" or "nahi", understands it, and updates the family portal. Nothing to type, nothing to read.

## How it works

1. At medicine time, the app speaks first, directly: "Namaste. Kya aapne BP ki dawa le li hai?" No name, no double greeting.
2. The patient answers by voice — "haan, kha liya hoon" or "nahi, abhi nahi khaayi hai".
3. "Haan" → the family portal updates instantly. "Nahi" → the app waits 10 minutes and asks again. The microphone stays off during the wait and opens again only when the app asks.
4. SOS: one big SOS button on the patient screen. Pressing it — or saying "mere ko chakkar aa raha hai" / "meri tabiyat kharab lag rahi hai" — sends an SOS alert to the family portal at once (red alert card + feed entry, with Call 112 and Mark resolved). The family portal shows today's medicines and updates — only when a medicine is confirmed taken.

## v1.9 changes (from v1.8)

- SOS is now one round 3D button (red gradient + layered shadow, sinks when pressed), with no caption underneath. Still red, still one button, still alerts the family portal instantly.
- No version badge anywhere — the header shows only the name "Dawai Bolti Hai".
- Medisafe-style palette: light grey canvas (#EDF0F3), white cards, one clinical blue (#1686C4), green only for "taken", red only for SOS/emergency.
- Decluttered: removed the subtitle, "Check voice", eyebrow/lead lines, the voice-type label, the "Demo" label, the "Updates" label and the empty-feed box. What remains is the medicine, the answer buttons, the SOS circle, and the family updates.

## v1.8 changes (from v1.6 — v1.6 submitted version untouched)

- Greeting removed everywhere: no name in any spoken line or on-screen text. First question is now "Namaste. Kya aapne BP ki dawa le li hai?" (with whichever medicine is due).
- SOS button on the patient screen + voice SOS ("chakkar aa raha hai", "tabiyat kharab hai") → instant alert on the family portal, with Call 112 and Mark resolved / Cancel SOS.
- Palette unified: one deep teal accent for all medicine dots, progress and feed marks; red reserved for SOS/emergency only.

## Features

- Natural Hindi voice (Kokoro-82M, `hf_beta`) — speaks sentence by sentence, like a person, not a robot. Falls back to the device Hindi voice while the AI voice is still loading.
- Understands Hindi answers in Devanagari and Roman script — "le li", "ले ली", "nahi", "नहीं", "kha chuka", "aadhe ghante baad" and more.
- Mic discipline: the microphone closes the moment an answer is understood and re-opens only for the next question.
- Family portal: today's medicines, taken/pending status, and a live update feed.
- Three medicines in the demo: BP, Sugar, Thyroid.
- No account, no API key, no server. The AI voice and listener load from CDN in the browser.

## Run locally

Chrome recommended (best Hindi speech recognition). Allow microphone access when asked.

```
python3 -m http.server 3000
```

Then open http://localhost:3000

## Deploy

Drag the `dist/` folder to Vercel Drop (or any static host). No build step needed.

## Project structure

```
index.html        Entry point
app.js            App logic: questions, answers, family portal, mic lifecycle
nlu.js            Hindi answer understanding (Devanagari + Roman)
ai-listener.js    Kokoro-82M voice + Whisper fallback listener
app.css           Minimal, professional UI
test/             NLU tests (100 cases)
dist/             Ready-to-deploy copy
```

## Tech

Plain HTML, CSS and JavaScript. Kokoro-82M (`onnx-community/Kokoro-82M-v1.0-ONNX`) for the voice, Whisper tiny for the fallback listener, Chrome Speech Recognition as the primary listener.

## Team

Team Bob The Builder — Ankit Kaushik Sharma, Ayush Kumar (PW IOI, Lucknow).

## Note

Prototype for the hackathon. It does not replace a doctor. In an emergency, call 112.
