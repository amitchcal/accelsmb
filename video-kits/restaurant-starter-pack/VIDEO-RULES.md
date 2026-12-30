# Rules for every AccelSMB video

Read this first, then the prompt for your business. The prompt wins where the two differ. Then read `VIDEO-METHOD.md`: the voice, the outline of the short restaurant video and the faults already met.

## 1. What to deliver

Two videos for the same business.

| | Owner's video | Detailed video |
|---|---|---|
| Length | 3 to 4 minutes | 12 to 18 minutes, with chapters |
| For | A busy owner | An owner who likes technology, or the person who reviews it for the owner |
| Answers | What am I missing? What do I get? How will it work for me? | How does each part work, screen by screen? |
| Screens | Short looks at real screens, mostly from the owner's side | Every step clicked through |

**Order of the owner's video**

1. Greeting and the business it is for (10 seconds)
2. Where such a business usually stands today and what it loses (40 seconds)
3. What the owner gets, as benefits (50 seconds)
4. The main functions, very short, each with its screen (60 seconds)
5. Where it works: website, mobile, WhatsApp, telephone (25 seconds)
6. How we get there: the first steps and what we need from the owner (25 seconds)
7. Closing question: "What would you change, and what would you add?" (10 seconds)

About 500 to 560 spoken words fill 4 minutes. Write the script and count the words before recording.

**Order of the detailed video:** where you stand today, being found, the customer's side, the daily work, the owner's side, money, coming back, figures before and now, help and languages, only what you need, how to start.

## 2. Say it honestly

- The app has run only on made-up data. Say so once in each video.
- WhatsApp, AI calls, payments, Google, the company search and company letters "start after they are set up with your own accounts".
- Improvements are targets. Never promise a place on Google, a mention by an AI assistant, a sales figure or a saving.
- Do not say that a special page for AI assistants, or question markup, helps on Google. Google says Search ignores llms.txt, and question results ended on 7 May 2026. You may say the page is clear text that search engines and AI assistants can read.
- Do not say that real phones were tested, or that alerts arrive while the phone app is closed.
- The receipt is not a GST invoice.
- Show nothing that the prompt lists as missing. Do not hint that it is there. "It can be built after we agree the scope" is allowed only in the detailed video.
- Statistics need a source and a date on screen. Without one, leave them out.

## 3. Names and words

- The company is Vividha Enterprise. The product is shown as "AccelSMB", described once as a sample brand name that can be changed.
- Do not say "white label" or "tenant".
- English with an Indian accent, in short sentences and plain words. Explain any technical word at once, or leave it out.
- Call the example business by its made-up name and say that names and figures are samples.
- **Prospect's name:** the prompt has a place for it. If it is filled, greet the prospect by business name at the start and the end, and put it on the title card. Never show the prospect as a customer, never use its logo or photos without permission, and keep the example business on the screens. If it is empty, make the general version.

## 4. Do not change the app

- No change to anything in `site/`, except the ports that `1-make-copy.mjs` sets.
- Something looks wrong or is missing? Leave it out of the video and list it for Amit at the end.
- Sample data may be added through the screens or `3-sample-business.mjs`.
- Do not open, change or stop anything in `C:\Amit\Projects\AccelSMB`, and stop only programs you started.
- No keys, passwords or real customers' details, on screen or in files.

## 5. How to record

Record on Amit's Windows computer with Claude Code. The kit uses Microsoft Edge, a Windows command and an online voice service that a cloud session usually cannot reach.

Each business has its own folder and port, so that sessions do not disturb each other:

| Business | Folder | Website port | Phone app port |
|---|---|---|---|
| Food chain | `C:\Videos\food` | 3310 | 3510 |
| Medicine chain | `C:\Videos\medicine` | 3320 | 3520 |
| Interior decoration | `C:\Videos\interior` | 3330 | 3530 |
| Consulting | `C:\Videos\consulting` | 3340 | 3540 |

**Do not use or change `C:\Videos\site`.** The thread "Make English web demo video" is using it to make the medicine, interior decoration and consulting videos. Do not record while it is recording, and ask Amit before making a video that it is already making.

1. Make the copy, start it, and fill the sample business (see `README.md`).
2. Open every screen you want to show, as a visitor, as the owner and as the staff. Note what is really there.
3. Write the script for both videos and check it against section 2 and the prompt.
4. Stop `2-start.mjs`. The recorder starts the same copy itself, so set the environment variable `COPY` to `one`.
5. Write a new `show.mjs` and new cards in `cards.mjs`. The ones in the kit are the restaurant's; use them as examples only. Their line about questions marked for Google is wrong and must not be copied. `gen.py` and `old_gen.py` rewrote an earlier script and are not needed.
6. `python say.py <voice>` makes the voice and `dur.json`. The voice is `en-IN-NeerjaExpressiveNeural` at speed -4%, the same as in both restaurant videos. The speed is already set in `say.py`.
7. `FAST=1` with `node show.mjs` rehearses into `dry/` with one picture per scene. Correct every line that starts with `!!`, and look at the pictures.
8. `node show.mjs` records into `take/`, then `node build.mjs` joins picture, voice, captions and chapters into `video.mp4`.

Things to know about the kit:

- One scene is `beat("id", "chapter", page, "spoken words", action)`. A card is `slide("id", "chapter", C.card, "spoken words")`. `say.py` finds the words by this exact form, so keep it, on one line and in double quotes.
- In `build.mjs`, a scene whose id begins with `01` to `09` or `160` to `169` is timed as a card. Give cards such ids, and all other scenes other numbers, such as `200`.
- `say.py` keeps a finished voice file. Delete that file when its words change.
- Names that the voice says wrongly are corrected in `spoken()` in `say.py`.
- The example business is found by its number in `PEOPLE` in `lib.mjs`. Add yours there.
- A sign-in is kept in `jar.json`. Delete it after making a new copy.
- For the phone, show the browser copy of the app or the website in a narrow window, and call it "on your phone" without claiming a test on a real one.
- For telephone, use `npm run event -- call` and `missed`. Show the saved summary. Do not act out a fake live call.

## 6. Check and deliver

- Watch both from start to end. Every spoken claim must match what is on screen at that moment.
- Check pictures and captions at the start, at each chapter and at the end. A person must judge the voice; say so.
- Also make a small copy of each, about 1 MB for each minute, that is easy to send on WhatsApp as a document. The restaurant video was 19 MB for 19 minutes.
- Save them as `AccelSMB-<business>-owner.mp4` and `AccelSMB-<business>-detailed.mp4`, with the scripts as text.
- Tell Amit in a few lines: length, what was left out and why, and what in the app looked wrong.
