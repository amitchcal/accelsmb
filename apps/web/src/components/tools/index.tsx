"use client";
import type { ToolId } from "@accelsmb/core";
import { Applications, Dues, Families, Products } from "./advisor";
import { Bookings } from "./bookings";
import { Batches, Files, Google, Reports, Support } from "./care";
import { Corporate } from "./corporate";
import { Discovery, Features, Growth } from "./growth";
import { Content } from "./content";
import type { Ctx } from "./kit";
import { Bills, Day, Members } from "./money";
import { Campaigns, Coupons, Links, Sequences } from "./reach";

const SCREENS: Record<ToolId, (p: { ctx: Ctx }) => React.ReactNode> = { bookings: Bookings, members: Members, dues: Dues, families: Families, applications: Applications, products: Products, bills: Bills, files: Files, batches: Batches, campaigns: Campaigns, content: Content, coupons: Coupons, sequences: Sequences, links: Links, google: Google, reports: Reports, day: Day, support: Support, growth: Growth, discovery: Discovery, corporate: Corporate, features: Features };
export function Tool({ id, ctx }: { id: ToolId; ctx: Ctx }) { const Screen = SCREENS[id]; return <Screen ctx={ctx} />; }
