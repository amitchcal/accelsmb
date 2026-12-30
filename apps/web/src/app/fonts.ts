import { Baloo_2, Baloo_Da_2, Hind, Hind_Siliguri } from "next/font/google";
const hind = Hind({ subsets: ["latin", "devanagari"], weight: ["400", "600", "700"], variable: "--font-hind", display: "swap" });
const hindBn = Hind_Siliguri({ subsets: ["bengali"], weight: ["400", "600", "700"], variable: "--font-hind-bn", display: "swap", preload: false });
export const fontClass = `${hind.variable} ${hindBn.variable}`;

// Client websites: a typeface family drawn for Indian signboards, in all three scripts.
const sign = Baloo_2({ subsets: ["latin", "devanagari"], weight: ["700"], variable: "--font-sign", display: "swap" });
const signBn = Baloo_Da_2({ subsets: ["bengali"], weight: ["700"], variable: "--font-sign-bn", display: "swap", preload: false });
export const siteFontClass = `${fontClass} ${sign.variable} ${signBn.variable}`;
