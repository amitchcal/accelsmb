export const appUrl = () => (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, "");
/** A client's public address. Their own domain is used only once Cloudflare is set up (CUSTOM_DOMAINS=1), so links never break before that. */
export const siteUrl = (t: { slug: string; domain: string | null }) => (t.domain && process.env.CUSTOM_DOMAINS === "1" ? `https://${t.domain}` : `${appUrl()}/${t.slug}`);
