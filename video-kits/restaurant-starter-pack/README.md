# AccelSMB starter pack

Version 1.0, 27 December 2026. Everything a new session needs to continue AccelSMB or to make a video of it. Nothing in here is a key or a password, and all people and figures in the samples are made up.

| Item | What it is |
|---|---|
| `code/accelsmb-baseline.bundle` | The complete code with its history. Branch `baseline` (1acf714) is the version to start from. `growth-and-roles` (8a9ffb1) is the version on Amit's computer, without the content features. `main` (785c00c) is older |
| `1-make-copy.mjs` | Makes a separate copy with its own ports |
| `2-start.mjs` | Starts that copy with made-up data |
| `3-sample-business.mjs` | Fills it with a medicine chain, an interior studio or a consulting business |
| `video-kit/` | The scripts that made the 19-minute restaurant video |
| `VIDEO-RULES.md` | Read this before making any video |
| `VIDEO-METHOD.md` | The voice, the outline and the recipe of the restaurant videos |

Needs Node 22.18 or newer, and Git. For videos also Microsoft Edge, Python with `edge-tts`, and ffmpeg, all of which were used for the earlier videos on Amit's computer.

## Only the code

    git clone -b baseline code/accelsmb-baseline.bundle accelsmb

Then read `CLAUDE.md`, `docs/how-it-works.md` and `docs/status.md`.

## A copy to show or record

    node 1-make-copy.mjs C:/Videos/medicine 3320
    node 2-start.mjs C:/Videos/medicine
    node 3-sample-business.mjs C:/Videos/medicine medicine

The website is then at port 3320 and the browser copy of the phone app at 3520. Sign-in codes appear in the window and in `practice.log`. The app gives only a few codes in 15 minutes, so keep a sign-in and use it again. Work on a new copy, never in `C:\Amit\Projects\AccelSMB`.

To play a customer, run this inside the copy's `site` folder: `npm run event`. It lists what it can do.

## What was checked

On 27 December 2026 a copy was made from this pack on Linux, built, started and filled with all three businesses; the websites, owner screens, a WhatsApp message, a missed call and an answered call worked on sample data. It was not tried on Windows, and no video was recorded from it.
