import { createRequire } from "node:module"; import { readFileSync, writeFileSync, existsSync } from "node:fs";
export const ROOT=import.meta.dirname.replaceAll("\\","/")+"/site/", S=import.meta.dirname+"/", SITE="http://localhost:3370";
const req=createRequire(ROOT+"package.json"); export const { chromium }=req("@playwright/test"); export const sharp=req("sharp");
export const PEOPLE={glow:"6000000231",glowdesk:"6000000235",shopstaff:"6000000015",branch:"6000000013",admin:"6000000001",owner:"6000000011",salon:"6000000021",grocer:"6000000051",pharmacy:"6000000061",clinic:"6000000071",gym:"6000000081",coaching:"6000000091",lab:"6000000101"};
const jf=S+"jar.json"; const jar=existsSync(jf)?JSON.parse(readFileSync(jf)):{};
export async function signIn(page,who){ if(jar[who]){await page.context().addCookies(jar[who]);return;}
 const ph=PEOPLE[who]; await page.goto(SITE+"/login"); await page.getByLabel("Mobile number").fill(ph); await page.getByRole("button",{name:"Send code"}).click(); await page.getByLabel("6-digit code").waitFor(); await page.waitForTimeout(400);
 await page.getByLabel("6-digit code").fill(code(ph)); await page.getByRole("button",{name:"Verify and continue"}).click(); await page.waitForURL(/\/(admin|app)$/); jar[who]=await page.context().cookies(); writeFileSync(jf,JSON.stringify(jar)); }
export const code=(ph)=>[...readFileSync(S+"practice.log","utf8").matchAll(new RegExp(`code for \\+91${ph}: (\\d{6})`,"g"))].at(-1)[1];
