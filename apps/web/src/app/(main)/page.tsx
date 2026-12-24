import { redirect } from "next/navigation";
import { currentUser, homeFor } from "@/server/page";
export default async function Root() { const p = await currentUser(); redirect(p ? homeFor(p) : "/login"); }
