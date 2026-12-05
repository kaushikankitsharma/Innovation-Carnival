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
