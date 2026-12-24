import { LOCALES, customerText } from "@accelsmb/core";
export default function NotFound() {
  return <main className="mx-auto grid min-h-dvh max-w-xl content-center gap-3 p-6"><h1 className="sign-type text-5xl">404</h1>{LOCALES.slice(0, 3).map((l) => <p key={l} lang={l} className="text-lg">{customerText(l, "notFound")}</p>)}</main>;
}
