# Salon video recording kit
1. Unzip baseline/AccelSMB-starter-pack.zip; use the code from financial-services/financial-services-f45d4f0.bundle; put it in `site/` beside these scripts, npm ci and build it.
2. Unpack sample-data.tar.gz beside the working folder as `data-salon0`. The dates are from 30 December 2026: for a later day, run start.sh, sample-business.mjs, stop.sh, backdate.mjs on an empty practice database instead.
3. `say.py en-IN-NeerjaExpressiveNeural show-short.mjs` makes the voice (or copy voice-short / voice-detailed into `voice/`, with dur.json and texts.json).
4. `reset.sh`, then `node show-short.mjs` or `show-detailed.mjs`, then `node build.mjs`. FAST=1 in front gives a quick rehearsal with pictures in `dry/`.
reset.sh must delete jar.json: old sign-in cookies make every owner screen show the Sign in page.
Paths inside the scripts point to ~/work/salon.
