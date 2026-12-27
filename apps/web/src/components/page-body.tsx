import { Fragment } from "react";
/** Shows the simple writing of an article or area page: "## " for a heading, "- " for a list line, an empty line between paragraphs. Nothing else has a meaning, so typed text can never become code. */
export function PageBody({ text }: { text: string }) {
  return <>{text.split(/\n\s*\n/).filter((b) => b.trim()).map((block, i) => {
    const parts: { kind: "h" | "li" | "p"; lines: string[] }[] = [];
    for (const raw of block.split("\n")) {
      const line = raw.trim(), kind = /^#{1,4}\s/.test(line) ? "h" : /^[-*]\s/.test(line) ? "li" : "p", clean = line.replace(/^(#{1,4}|[-*])\s+/, "").replace(/\*\*/g, "");
      if (!clean) continue;
      const last = parts.at(-1);
      if (last && last.kind === kind && kind !== "h") last.lines.push(clean); else parts.push({ kind, lines: [clean] });
    }
    return <Fragment key={i}>{parts.map((p, j) => (p.kind === "h" ? <h2 key={j} className="mt-4 text-2xl font-bold">{p.lines[0]}</h2> : p.kind === "li" ? <ul key={j} className="grid list-disc gap-1 pl-6">{p.lines.map((l, k) => <li key={k}>{l}</li>)}</ul> : <p key={j} className="whitespace-pre-line leading-relaxed">{p.lines.join("\n")}</p>))}</Fragment>;
  })}</>;
}
