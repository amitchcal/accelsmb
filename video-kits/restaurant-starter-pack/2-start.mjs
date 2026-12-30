// Starts a copy made by 1-make-copy.mjs and keeps what it prints in practice.log, where the recorder finds the sign-in codes.
//   node 2-start.mjs <folder>        leave this window open; Ctrl+C stops it
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { join, resolve } from "node:path";

const to = resolve(process.argv[2] ?? "."), log = createWriteStream(join(to, "practice.log"), { flags: "a" });
const child = spawn(process.execPath, ["scripts/practice.mjs"], { cwd: join(to, "site") });
for (const s of [child.stdout, child.stderr]) s.on("data", (d) => { process.stdout.write(d); log.write(d); });
child.on("exit", (code) => process.exit(code ?? 0));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => child.kill(s));
