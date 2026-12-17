import type { WorkGroup, WorkItem } from "./workforce-tasks";

export const defaults = {
  growth: 20,
  adoption: 65,
  hours: 120,
  spare: 5,
  rate: 85,
  aiCost: 3000,
  transferRate: 55,
  horizon: 12,
};
export type Settings = typeof defaults;
export function scenarios(
  group: WorkGroup,
  others: WorkGroup[],
  tasks: WorkItem[],
  settings: Settings,
) {
  const { growth, adoption, hours, spare, rate, aiCost, transferRate } =
    settings;
  const capacity = group.fte * hours;
  const level = (p: WorkGroup, t: WorkItem) =>
    p.skills.find((x) => x.skill === t.skill)?.current ?? null;
  return ["Today", "Demand growth", "AI redesign", "AI + cross-staffing"].map(
    (name, index) => {
      const pools = others
        .filter((p) => p.role === group.role && p.location !== group.location)
        .map((p) => ({ p, free: (p.fte * hours * spare) / 100, used: 0 }));
      let available = capacity;
      const rows = tasks.map((t) => {
        const volume = t.volume * (index ? 1 + growth / 100 : 1);
        const raw = (volume * t.minutes) / 60;
        const assisted =
          index >= 2 && t.potential > 0 ? (volume * adoption) / 100 : 0;
        const gross = (assisted * t.minutes * t.potential) / 6000;
        const review = (assisted * t.review) / 60;
        const need = raw - gross + review;
        const current = level(group, t);
        const qualified = current !== null && current >= t.level;
        const eligible = pools.filter(
          (d) => t.transferable && (level(d.p, t) ?? 0) >= t.level,
        );
        return {
          t,
          volume,
          raw,
          gross,
          review,
          need,
          current,
          qualified,
          eligible,
          local: 0,
          moved: 0,
          gap: need,
          transfers: [] as { from: string; hours: number }[],
        };
      });
      // Reserve local hours for work with no eligible alternative, then allocate by task order.
      for (const r of [...rows].sort(
        (a, b) => a.eligible.length - b.eligible.length,
      )) {
        if (!r.qualified) continue;
        r.local = Math.min(available, r.need);
        available -= r.local;
        r.gap -= r.local;
      }
      if (index === 3) {
        for (const r of [...rows].sort(
          (a, b) => a.eligible.length - b.eligible.length,
        )) {
          for (const d of r.eligible) {
            const n = Math.min(r.gap, d.free - d.used);
            if (n <= 0) continue;
            r.transfers.push({ from: d.p.location, hours: n });
            d.used += n;
            r.moved += n;
            r.gap -= n;
          }
        }
      }
      const sum = (
        key: "raw" | "gross" | "review" | "need" | "local" | "moved" | "gap",
      ) => rows.reduce((n, r) => n + r[key], 0);
      const gap = sum("gap"),
        moved = sum("moved"),
        cost =
          gap * rate +
          moved * transferRate +
          (index >= 2 && adoption > 0 ? aiCost : 0);
      return {
        name,
        rows,
        pools,
        capacity,
        raw: sum("raw"),
        gross: sum("gross"),
        review: sum("review"),
        need: sum("need"),
        local: sum("local"),
        moved,
        gap,
        fte: gap / hours,
        cost,
        unused: available,
        skillGap: rows.reduce((n, r) => n + (r.qualified ? 0 : r.gap), 0),
      };
    },
  );
}
