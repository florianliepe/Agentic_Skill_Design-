import type { WorkItem } from "./workforce-tasks";
export type Inputs = {
  volume: number;
  minutes: number;
  fte: number;
  growth: number;
  hours: number;
  adoption: number;
};
export type Option = {
  change: string;
  human: string;
  future: string;
  why: string;
  refs: number[];
  potential: number;
  review: number;
  level: number;
};
export function impact(items: WorkItem[], index: number, v: Inputs, o: Option) {
  const growth = 1 + v.growth / 100;
  const raw = (v.volume * growth * v.minutes) / 60;
  const assisted =
    (items[index]?.locked??index === 4) || o.potential === 0
      ? 0
      : (v.volume * growth * v.adoption) / 100;
  const gross = (assisted * v.minutes * o.potential) / 6000;
  const review = (assisted * o.review) / 60;
  const task = raw - gross + review;
  const other = items.reduce(
    (sum, t, i) =>
      sum + (i === index ? 0 : (t.volume * growth * t.minutes) / 60),
    0,
  );
  const total = (other + task) / v.hours;
  return {
    raw,
    assisted,
    gross,
    reviewHours: review,
    task,
    total,
    delta: (review - gross) / v.hours,
    shortfall: Math.max(0, total - v.fte),
  };
}
