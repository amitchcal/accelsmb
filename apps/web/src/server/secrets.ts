import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { isLocal } from "./llm";

/** Clients' own payment keys are stored only in this encrypted form. SECRETS_KEY stays in the host's settings, never in the database. */
function key(): Buffer {
  const s = process.env.SECRETS_KEY;
  if (!s || s.length < 32) { if (isLocal()) return Buffer.from(hkdfSync("sha256", "local-development-only", "", "accelsmb", 32)); throw new Error("SECRETS_KEY (32+ characters) is required in production"); }
  return Buffer.from(hkdfSync("sha256", s, "", "accelsmb", 32));
}
/** `owner` is mixed in, so a value copied to another client's row cannot be opened. */
export function seal(plain: string, owner: string): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv).setAAD(Buffer.from(owner));
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1.${Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url")}`;
}
export function unseal(sealed: string, owner: string): string {
  const b = Buffer.from(sealed.replace(/^v1\./, ""), "base64url");
  const d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12)).setAAD(Buffer.from(owner)).setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
