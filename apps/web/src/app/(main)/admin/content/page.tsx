import { requirePage } from "@/server/page";
import { allContent } from "@/server/content";
import { AllContent } from "./list";
export const metadata = { title: "Content" };
export default async function ContentPage() { return <AllContent rows={await allContent(await requirePage("admin", "tenants.manage"))} />; }
