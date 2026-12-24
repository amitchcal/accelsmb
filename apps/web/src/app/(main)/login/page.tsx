import { redirect } from "next/navigation";
import { currentUser, homeFor } from "@/server/page";
import { LoginForm } from "./form";
export const metadata = { title: "Sign in" };
export default async function Login() { const p = await currentUser(); if (p) redirect(homeFor(p)); return <LoginForm />; }
