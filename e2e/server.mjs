import { spawn } from "node:child_process";
import { createWriteStream, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const root = join(import.meta.dirname, "..");
const slot = Number(process.env.E2E_SLOT || 0);
const data = join(root, `.data-e2e-${slot}`);
rmSync(data, { recursive: true, force: true });
writeFileSync(join(root, `e2e-sessions-${slot}.json`), "{}");
const child = spawn(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "start", "-p", String(3100 + slot)], {
  cwd: join(root, "apps/web"), stdio: ["ignore", "pipe", "inherit"],
  env: { ...process.env, DATABASE_URL: "", ACCELSMB_LOCAL: "1", ACCELSMB_DATA_DIR: data, APP_URL: `http://localhost:${3100 + slot}`, VOICE_WEBHOOK_SECRET: "e2e-only", JOBS_SECRET: "e2e-only" },
});
child.stdout.pipe(createWriteStream(join(root, `e2e-server-${slot}.log`)));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { child.kill(); process.exit(); });
child.on("exit", (c) => process.exit(c ?? 1));
