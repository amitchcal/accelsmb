import type { DiscoveryView, FoundOrganisation, GrowthView, Organisation, OrganisationDetail, OutreachView, ProspectAudit, SwitchKey, SwitchesView } from "./index.ts";

type Call = <T>(method: string, path: string, body?: unknown) => Promise<T>;
type Ok = { ok: true };
type Id = { id: string };
/** Switches, being found, before and after, and companies. */
export const reachCalls = (call: Call) => {
  const t = (id: string, path: string) => `/tenants/${id}${path}`;
  return {
    switches: (id: string) => call<SwitchesView>("GET", t(id, "/switches")),
    askSwitch: (id: string, key: SwitchKey) => call<Ok>("POST", t(id, "/switches/ask"), { key }),
    discovery: (id: string) => call<DiscoveryView>("GET", t(id, "/discovery")),
    saveDetails: (id: string, v: unknown) => call<Ok>("PUT", t(id, "/details"), v),
    addSearchCheck: (id: string, v: unknown) => call<Id>("POST", t(id, "/search-checks"), v),
    growthView: (id: string) => call<GrowthView>("GET", t(id, "/before-after")),
    saveBaseline: (id: string, v: unknown) => call<Ok>("PUT", t(id, "/baseline"), v),
    organisations: (id: string) => call<Organisation[]>("GET", t(id, "/organisations")),
    organisation: (id: string, org: string) => call<OrganisationDetail>("GET", t(id, `/organisations/${org}`)),
    addOrganisation: (id: string, v: unknown) => call<Id>("POST", t(id, "/organisations"), v),
    updateOrganisation: (id: string, org: string, v: unknown) => call<Ok>("PATCH", t(id, `/organisations/${org}`), v),
    touchOrganisation: (id: string, org: string, v: unknown) => call<Ok>("POST", t(id, `/organisations/${org}/touches`), v),
    importOrganisations: (id: string, csv: string) => call<{ added: number; skipped: number }>("POST", t(id, "/organisations/import"), { csv }),
    findOrganisations: (id: string, v: unknown) => call<{ practice: boolean; found: FoundOrganisation[] }>("POST", t(id, "/organisations/find"), v),
    addFound: (id: string, v: unknown) => call<{ added: number; skipped: number }>("POST", t(id, "/organisations/add-found"), v),
    outreach: (id: string) => call<OutreachView>("GET", t(id, "/outreach")),
    createOutreach: (id: string, v: unknown) => call<Id>("POST", t(id, "/outreach"), v),
    updateOutreach: (id: string, campaign: string, v: unknown) => call<Ok>("PUT", t(id, `/outreach/${campaign}`), v),
    moveOutreach: (id: string, campaign: string, to: "running" | "paused") => call<Ok>("POST", t(id, `/outreach/${campaign}/move`), { to }),
    saveMailbox: (id: string, v: unknown) => call<Ok>("PUT", t(id, "/outreach-mailbox"), v),
    warmup: (id: string, step: "start" | "finish") => call<Ok>("POST", t(id, "/outreach-mailbox/warmup"), { step }),
    prospectAudits: (prospect: string) => call<ProspectAudit[]>("GET", `/prospects/${prospect}/audits`),
    auditProspect: (prospect: string, v: unknown) => call<ProspectAudit>("POST", `/prospects/${prospect}/audits`, v),
    visit: (site: string, v: { ref?: string; source?: string; medium?: string; path?: string; again?: boolean }) => call<Ok>("POST", `/site/${site}/visit`, v),
  };
};
