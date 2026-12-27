// Starts the finished website and the browser copy of the phone app on this computer, with made-up data and no outside accounts.
//   npm run practice              uses the practice database called "one", and makes it the first time
//   npm run practice -- two       the same with another name, which gives a fresh start without deleting anything
//   npm run practice -- two --wifi  links use this computer's Wi-Fi address, for a real phone
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { migrate, openDb, seedSample, seedShowcase } from "../packages/db/src/index.ts";

const root = join(import.meta.dirname, ".."), args = process.argv.slice(2), name = args.find((a) => !a.startsWith("-")) ?? "one";
if (!/^[a-z0-9-]{1,20}$/.test(name)) { console.error("Use a short name with small letters and digits, such as: npm run practice -- two"); process.exit(1); }
// Taken out again when the work on this branch is finished: keeps a half-built version away from anyone's practice data.
if (!args.includes("--unfinished")) { console.error("This folder currently holds unfinished work, so the practice copy is not started and nothing was changed. The delivered version is the one called main."); process.exit(1); }
const free = (port) => new Promise((done) => { const s = createServer().once("error", () => done(false)).once("listening", () => s.close(() => done(true))).listen(port); });
for (const port of [3000, 3200]) if (!(await free(port))) { console.error(`Something is already running on port ${port}. Go to the window where it runs, press Ctrl+C, and try again.`); process.exit(1); }

const run = (what, script) => { console.log(`\n${what}. This takes a few minutes the first time.\n`); if (spawnSync(`npm run ${script}`, { cwd: root, shell: true, stdio: "inherit" }).status) process.exit(1); };
if (args.includes("--build") || !existsSync(join(root, "apps/web/.next/BUILD_ID"))) run("Building the website", "build");
if (args.includes("--build") || !existsSync(join(root, "apps/mobile/dist-web/index.html"))) run("Building the browser copy of the phone app", "preview:build -w @accelsmb/mobile");

const dir = join(root, `.data-practice-${name}`), first = !existsSync(dir), db = await openDb({ dir });
await migrate(db, join(root, "packages/db/migrations"));
if (await seedSample(db)) await seedShowcase(db);
if (first) await db.system(async (tx) => {
  // Shops that take orders are open day and night, so the time you test at does not matter. The others keep their hours.
  const day = { open: "00:00", close: "00:00" }, hours = Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, day]));
  await tx.query("update tenants set profile = jsonb_set(profile, '{hours}', $1) where slug in ('demo-biryani','demo-sweets','demo-restaurant','demo-grocer','demo-pharmacy')", [JSON.stringify(hours)]);
  // Stands in for each shop's own review page, so that the button can be seen.
  await tx.query(`update tenants set profile = profile || '{"googleReviewUrl":"https://www.google.com/maps"}' where slug like 'demo-%'`);
  // Made-up connection numbers, so that "npm run event" can play the part of WhatsApp and the phone line.
  for (const [i, t] of (await tx.query("select id from tenants where slug like 'demo-%' order by slug")).entries())
    await tx.query("update tenants set whatsapp_phone_number_id = $2, voice_number = $3, voice_agent_id = $4 where id = $1", [t.id, `90000000000${10 + i}`, `+9160000009${10 + i}`, `00000000-0000-4000-8000-0000000000${10 + i}`]);
});
await db.close();

const wifi = Object.values(networkInterfaces()).flat().find((n) => n?.family === "IPv4" && !n.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(n.address))?.address;
if (args.includes("--wifi") && !wifi) { console.error("This computer is not on a Wi-Fi network."); process.exit(1); }
const site = `http://${args.includes("--wifi") ? wifi : "localhost"}:3000`;
// Every outside account is switched off here, even when apps/web/.env.local has keys. Nothing can be sent and no money can move.
const off = Object.fromEntries(["DATABASE_URL", "META_WA_PHONE_NUMBER_ID", "META_WA_ACCESS_TOKEN", "WA_AUTH_TEMPLATE_NAME", "META_GRAPH_VERSION", "GEMINI_API_KEY", "RESEND_API_KEY", "BOLNA_API_KEY", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_PLACES_API_KEY", "BORZO_LIVE", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "CUSTOM_DOMAINS", "TRUSTED_IP_HEADER"].map((k) => [k, ""]));
const practice = Object.fromEntries(["META_APP_SECRET", "META_VERIFY_TOKEN", "VOICE_WEBHOOK_SECRET", "JOBS_SECRET", "LEADS_WEBHOOK_SECRET", "POS_WEBHOOK_SECRET"].map((k) => [k, "practice-only"]));
const env = { ...process.env, ...off, ...practice, ACCELSMB_LOCAL: "1", ACCELSMB_DATA_DIR: dir, APP_URL: site, API_PORT: "3000" };
const children = [
  spawn(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "start", "-p", "3000"], { cwd: join(root, "apps/web"), stdio: "inherit", env }),
  spawn(process.execPath, [join(root, "e2e/mobile-preview.mjs")], { stdio: "inherit", env }),
];
console.log(`
Practice copy "${name}"${first ? " (new)" : ""}
  Staff sign-in      ${site}/login
  A client's site    ${site}/demo-biryani
  Phone app          ${site.replace("3000", "3200")}
Sign-in codes appear in this window. Nothing is sent to anyone and no money moves.
Keep this window open while you test. Press Ctrl+C to stop.
`);
const stop = (code) => { for (const c of children) c.kill(); process.exit(code); };
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => stop(0));
for (const c of children) c.on("exit", (code) => stop(code ?? 1));
