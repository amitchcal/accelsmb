import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { can, type Capability, type Principal } from "@accelsmb/core";
import { COOKIE, principalFor } from "./auth";

export const currentUser = cache(async () => principalFor((await cookies()).get(COOKIE)?.value));
export const homeFor = (p: Principal) => (p.role === "agency_admin" ? "/admin" : "/app");
/** For pages. The API and the database check again on their own. */
export async function requirePage(area: "admin" | "app", cap?: Capability): Promise<Principal> {
  const p = await currentUser();
  if (!p) redirect("/login");
  if ((area === "admin") !== (p.role === "agency_admin")) redirect(homeFor(p));
  if (cap && !can(p, cap)) redirect(homeFor(p));
  return p;
}
