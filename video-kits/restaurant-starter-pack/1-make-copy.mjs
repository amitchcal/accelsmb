// Makes a separate copy of AccelSMB for one video, with its own ports and made-up data, so that several videos can be made at the same time.
//   node 1-make-copy.mjs <folder> <port>      for example: node 1-make-copy.mjs C:/Videos/medicine 3320
// The website uses <port>; the browser copy of the phone app uses <port> + 200.
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [folder, p] = process.argv.slice(2), port = Number(p), here = import.meta.dirname;
if (!folder || !Number.isInteger(port) || port < 3300 || port > 3399) { console.error("Give a folder and a port from 3300 to 3399, such as: node 1-make-copy.mjs C:/Videos/medicine 3320"); process.exit(1); }
const to = resolve(folder), site = join(to, "site"), run = (cmd, cwd) => execSync(cmd, { cwd, stdio: "inherit" });
if (existsSync(site)) { console.error(`${site} is already there. Choose another folder.`); process.exit(1); }

mkdirSync(to, { recursive: true });
cpSync(join(here, "video-kit"), to, { recursive: true });
run(`git clone -q -b baseline "${join(here, "code/accelsmb-baseline.bundle")}" site`, to);

const change = (file, pairs) => { let s = readFileSync(file, "utf8"); for (const [a, b] of pairs) s = s.replace(a, b); writeFileSync(file, s); };
// Whole numbers only, so that sample phone numbers which contain 3000 stay as they are.
const ports = [[/\b3000\b/g, String(port)], [/\b3200\b/g, String(port + 200)]];
for (const f of ["scripts/practice.mjs", "scripts/event.mjs", "e2e/mobile-preview.mjs"]) change(join(site, f), ports);
change(join(to, "lib.mjs"), [["http://localhost:3300", `http://localhost:${port}`]]);
writeFileSync(join(to, "port.txt"), String(port));

run("npm ci --no-audit --no-fund", site);
run("npm run build", site);
run("npm run preview:build -w @accelsmb/mobile", site);
console.log(`\nReady. Next: node 2-start.mjs "${to}"`);
