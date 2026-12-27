import { notFound } from "next/navigation";
import { articleMeta, findSite, needSite, siteParts } from "@/server/storefront";
import { ContentPage } from "../../content-parts";
type Props = { params: Promise<{ tenant: string; slug: string }> };
export async function generateMetadata({ params }: Props) {
  const f = await findSite(params), { slug } = await params, page = f && (await siteParts(f.site)).articles.find((p) => p.slug === slug);
  return page ? articleMeta(f, page) : { title: "Not found", robots: { index: false } };
}
export default async function ArticlePage({ params }: Props) {
  const f = await needSite(params), { slug } = await params, page = (await siteParts(f.site)).articles.find((p) => p.slug === slug);
  if (!page) notFound();
  return <ContentPage {...f} page={page} />;
}
