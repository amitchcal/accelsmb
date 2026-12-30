# How the AccelSMB videos are made

Goes with `baseline/VIDEO-RULES.md`. That file has the rules; this one has the recipe that worked for the restaurant videos.

## Voice
- `en-IN-NeerjaExpressiveNeural`, speed `-4%` (edge-tts). The same voice in the long and the short video.
- Respelled for the voice only, never in captions: Vividha = Vividhaa, AccelSMB = Accel S M B, QR = Q R, Biryani = Biryaani, Firni = Feerni.
- Short sentences. About 145 spoken words a minute.

## Order of work
1. Own copy of the app, own ports, own made-up data. Never the folder Amit uses.
2. Look at every screen first. Write only what is there.
3. Make the detailed video first as a recording, scene by scene. Every scene is kept as its own file, `build/<id>.mp4`.
4. The short video is cut from those scenes, with new words, new cards and new captions. It needs no second recording.
5. Look at one picture for every 4 seconds of the finished video, and listen for silences longer than 2 seconds by machine. A person judges the voice.

## Outline of the short video (14 parts, 3:49, about 520 words)
| Part | Shows |
|---|---|
| Greeting | Card: who it is for, samples only |
| What you may be missing today | Card with 5 points, one sentence each |
| Your report | Audit report: today, what can improve, target is not a guarantee |
| Get found | Website, checklist, monthly look-up |
| Direct orders | Order, payment, staff accept, map, booking |
| Website chat and WhatsApp | Assistant answers, hands over to a person |
| Telephone | Missed call, AI call summary |
| Bigger orders | Companies nearby, letters after approval |
| Customers come back | Customer list, offer, club |
| Web, phone and app | Five phone-size pictures on one card |
| Owner and shop views | Owner, branch, shop staff |
| Is it working? | Before and now, where customers come from |
| How we do it | Card with 5 steps; outside accounts start after setup |
| Your turn | What would you change, what would you add? |

For another business, keep the frame and replace the middle parts with what that business really has.

## Things that went wrong once
- ffmpeg sometimes stands still. The short video's `build.mjs` gives each call 90 seconds and tries again.
- Screen recordings and cards used different colour ranges, so the cards looked washed out when joined. The short `build.mjs` converts both to the same range (bt709, tv).
- Read and write every JSON file as UTF-8, or the dot in the chapter names breaks.
- Correcting one scene: change its words in `texts.json` and `take/marks.json`, delete its voice file, run `say.py`, then `node rebuild-some.mjs <id>`. The other scenes stay as they are.

## Files
- Long video: `.data-video/source-restaurant/`. Short video: `.data-video/source-restaurant-short/` (`scenes.mjs` is the script, `build.mjs` joins it, `phones.mjs` takes the phone pictures).
