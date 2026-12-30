export type QuotaLevel = "ok" | "soft" | "hard";
/** Blueprint ADM-03: soft alert at 80% of the monthly budget, hard alert at 100%. */
export function quota(spentPaise: number, budgetPaise: number): { percent: number; level: QuotaLevel } {
  if (budgetPaise <= 0) return { percent: spentPaise > 0 ? 100 : 0, level: spentPaise > 0 ? "hard" : "ok" };
  const ratio = spentPaise / budgetPaise;
  return { percent: Math.floor(ratio * 100), level: ratio >= 1 ? "hard" : ratio >= 0.8 ? "soft" : "ok" };
}
