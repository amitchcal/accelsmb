import { findSite, needSite, pageMeta } from "@/server/storefront";
import { PlainPage } from "../plain";
type Props = { params: Promise<{ tenant: string }> };
export async function generateMetadata({ params }: Props) { const f = await findSite(params); return f ? pageMeta(f, "/privacy", `Privacy at ${f.site.name}`, `What ${f.site.name} keeps when you chat, call or leave your number, who sees it, and how to have it removed.`) : {}; }
export default async function Privacy({ params }: Props) {
  const { site, base } = await needSite(params), p = site.profile, h = "mt-4 text-2xl font-bold";
  return (
    <PlainPage site={site} base={base} title="Privacy" lang="en">
      <p>This page explains what {site.name} keeps when you contact us, and why.</p>
      <h2 className={h}>What we keep</h2>
      <p>Messages you send us here or on WhatsApp, your name and phone number if you give them, a written record of calls answered by our voice assistant, and any rating or comment you leave. We use these to answer you and to run our service.</p>
      <h2 className={h}>Who sees it</h2>
      <p>Our own staff, and AccelSMB, the company that runs this website and chat for us. An AI service reads messages and voice notes to prepare replies. WhatsApp messages also pass through Meta. We do not sell your details.</p>
      <h2 className={h}>On your device</h2>
      <p>If you use the chat, your browser keeps one random code so that you can come back to the same conversation. For 30 days it also remembers which page or link first brought you here, so that we know what helps people find us; this is kept with your details only if you then write to us, order or book. We do not use advertising trackers on this website.</p>
      <h2 className={h}>Messages from us</h2>
      <p>If you write to us on WhatsApp, or tick the box in the website chat, we may message you about your enquiry and ask how we did. Reply STOP at any time and these messages end.</p>
      <h2 className={h}>See, correct or remove your details</h2>
      <p>Contact us{p.phone && <> on <a className="underline" href={`tel:${p.phone}`}>{p.phone}</a></>}{p.email && <> or at <a className="underline" href={`mailto:${p.email}`}>{p.email}</a></>} and tell us what you would like done.</p>
    </PlainPage>
  );
}
