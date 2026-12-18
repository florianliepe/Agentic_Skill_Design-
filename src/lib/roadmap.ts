import type { portfolio, Portfolio } from "./transformation";
import { levers, names, type Action } from "./workforce-options";

export type Teams = ReturnType<typeof portfolio>["teams"];
export type Start = { team: string; action: Action; q: number };
const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);
const cents = (n: number) => Math.round(n * 100) / 100;
export function scheduleTeam(
  team: Teams[number],
  starts: Start[],
  p: Portfolio,
) {
  const months = team.reference.months.map((baseline, i) => {
    let mask = 0,
      setup = 0;
    for (const { q, action } of starts) {
      const offset = q * 3;
      if (i === offset) setup += levers[action].setup;
      if (i >= offset + levers[action].lead) mask |= 1 << names.indexOf(action);
    }
    // Reuse monthly states for precisely the levers that have completed their lead time.
    const state = team.candidates[mask].months[i];
    let score = 0,
      weight = 0;
    for (const a of names) {
      const hours = state.effect[a];
      if (!hours) continue;
      weight += hours;
      score +=
        hours *
        levers[a].ratings.reduce(
          (s, r, k) => s + r * (k === p.priority ? 12 : 4),
          0,
        );
    }
    return {
      setup,
      operating: cents(state.operating),
      cover: cents(state.uncovered),
      baseline: cents(baseline.uncovered),
      gap: state.gap,
      weight,
      score,
      effect: state.effect,
    };
  });
  return {
    months,
    starts,
    spend: Array.from({ length: p.horizon / 3 }, (_, q) =>
      cents(
        sum(months.slice(q * 3, q * 3 + 3).map((m) => m.setup + m.operating)),
      ),
    ),
    due: months[p.deadline - 1].gap,
    end: months.at(-1)!.gap,
    cover: sum(months.map((m) => m.cover)),
    weight: sum(months.map((m) => m.weight)),
    score: sum(months.map((m) => m.score)),
  };
}
export function businessCase(
  plans: ReturnType<typeof scheduleTeam>[],
  p: Portfolio,
) {
  let cumulative = 0;
  const quarters = Array.from({ length: p.horizon / 3 }, (_, q) => {
    const months = plans.flatMap((r) => r.months.slice(q * 3, q * 3 + 3));
    const setup = sum(months.map((m) => m.setup)),
      operating = cents(sum(months.map((m) => m.operating))),
      spend = cents(setup + operating);
    const cover = cents(sum(months.map((m) => m.cover))),
      baseline = cents(sum(months.map((m) => m.baseline)));
    const net = cents(baseline - cover - spend);
    cumulative = cents(cumulative + net);
    return {
      setup,
      operating,
      spend,
      cover,
      baseline,
      net,
      cumulative,
      gap: sum(plans.map((r) => r.months[3 * q + 2].gap)),
    };
  });
  const spend = cents(sum(quarters.map((q) => q.spend))),
    cover = cents(sum(quarters.map((q) => q.cover))),
    baseline = cents(sum(quarters.map((q) => q.baseline)));
  const weight = sum(plans.map((r) => r.weight));
  return {
    quarters,
    spend,
    cover,
    baseline,
    total: cents(spend + cover),
    net: cumulative,
    roi: spend ? (100 * cumulative) / spend : null,
    fit: weight ? sum(plans.map((r) => r.score)) / weight : 0,
    due: sum(plans.map((r) => r.due)),
    end: sum(plans.map((r) => r.end)),
    payback:
      quarters.findIndex(
        (q, i) =>
          q.cumulative > 0 && quarters.slice(i).every((x) => x.cumulative >= 0),
      ) + 1,
  };
}
export type Limits = {
  objective?: "coverage" | "net";
  budget: number;
  caps: number[];
  days: number[];
  effort: Record<Action, number>;
};
export function defaultLimits(horizon: number): Limits {
  return {
    budget: horizon * 30000,
    caps: Array(horizon / 3).fill(110000),
    days: Array(horizon / 3).fill(65),
    effort: { Build: 18, Buy: 12, Borrow: 5, Bot: 30, Retain: 6 },
  };
}
export function validLimits(l: Limits, horizon: number) {
  const valid = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1e9;
  return (
    !!l &&
    (l.objective === undefined ||
      l.objective === "coverage" ||
      l.objective === "net") &&
    valid(l.budget) &&
    [l.caps, l.days].every(
      (a) => Array.isArray(a) && a.length === horizon / 3 && a.every(valid),
    ) &&
    names.every((a) => valid(l.effort?.[a]))
  );
}

type Plan = ReturnType<typeof scheduleTeam>;
function state(plans: Plan[], days: number[], p: Portfolio) {
  const quarterly = Array.from({ length: p.horizon / 3 }, (_, i) =>
    cents(sum(plans.map((r) => r.spend[i]))),
  );
  const spend = cents(sum(quarterly)),
    weight = sum(plans.map((r) => r.weight));
  return {
    plans,
    quarterly,
    spend,
    days,
    cost: cents(spend + sum(plans.map((r) => r.cover))),
    due: sum(plans.map((r) => r.due)),
    end: sum(plans.map((r) => r.end)),
    fit: weight ? Math.round(sum(plans.map((r) => r.score)) / weight) : 0,
  };
}
type State = ReturnType<typeof state>;
const compare = (a: State, b: State) =>
  Math.round((a.due - b.due) * 1e6) ||
  Math.round((a.end - b.end) * 1e6) ||
  b.fit - a.fit ||
  a.cost - b.cost;
export function feasible(s: State, l: Limits) {
  return (
    s.spend <= l.budget &&
    s.quarterly.every((x, q) => x <= l.caps[q] && s.days[q] <= l.days[q])
  );
}
export function assess(teams: Teams, p: Portfolio, l: Limits, starts: Start[]) {
  if (!validLimits(l, p.horizon)) throw Error("Invalid constraints");
  const days = l.days.map(() => 0),
    seen = new Set<string>();
  for (const x of starts) {
    const key = x.team + "/" + x.action;
    if (
      seen.has(key) ||
      !names.includes(x.action) ||
      !teams.some((t) => t.key === x.team) ||
      !Number.isInteger(x.q) ||
      x.q < 0 ||
      x.q >= days.length
    )
      throw Error("Invalid launch");
    seen.add(key);
    days[x.q] += l.effort[x.action];
  }
  return state(
    teams.map((t) =>
      scheduleTeam(
        t,
        starts.filter((x) => x.team === t.key),
        p,
      ),
    ),
    days,
    p,
  );
}

// Bounded search keeps high-coverage and lower-spend alternatives in contention.
export function optimize(teams: Teams, p: Portfolio, l: Limits) {
  const rank =
    l.objective === "net"
      ? (a: State, b: State) => a.cost - b.cost || compare(a, b)
      : compare;
  const zero = assess(teams, p, l, []);
  let beam = [zero];
  const width = teams.length * p.horizon > 400 ? 8 : 36;
  const actions = teams
    .flatMap((t, i) =>
      names.map((a, j) => ({
        i,
        a,
        benefit: t.reference.end.gap - t.candidates[1 << j].end.gap,
      })),
    )
    .sort((a, b) => b.benefit - a.benefit);
  for (const { i, a } of actions) {
    const t = teams[i],
      next = [...beam];
    const cache = new Map<string, Plan>();
    for (const prev of beam) {
      const old = prev.plans[i];
      for (let q = 0; q < l.days.length; q++) {
        if (
          q * 3 + levers[a].lead >= p.horizon ||
          prev.days[q] + l.effort[a] > l.days[q]
        )
          continue;
        const starts = [...old.starts, { team: t.key, action: a, q }];
        const key = starts.map((s) => s.action + s.q).join(",");
        let plan = cache.get(key);
        if (!plan) {
          plan = scheduleTeam(t, starts, p);
          cache.set(key, plan);
        }
        if (
          !starts.every((s) => plan!.months.some((m) => m.effect[s.action] > 0))
        )
          continue;
        if (
          plan.spend.some(
            (v, k) => cents(prev.quarterly[k] - old.spend[k] + v) > l.caps[k],
          )
        )
          continue;
        const plans = prev.plans.slice();
        plans[i] = plan;
        const days = prev.days.slice();
        days[q] += l.effort[a];
        const candidate = state(plans, days, p);
        if (feasible(candidate, l)) next.push(candidate);
      }
    }
    next.sort(rank);
    const keep = next.slice(0, width);
    const economical = next
      .slice()
      .sort(
        (x, y) =>
          (zero.due - y.due) / Math.max(1, y.spend) -
            (zero.due - x.due) / Math.max(1, x.spend) || compare(x, y),
      );
    beam = Array.from(
      new Set([...keep, ...economical.slice(0, Math.ceil(width / 3)), zero]),
    );
  }
  for (const key of ["best", "chosen"] as const) {
    const immediate = assess(
      teams,
      p,
      l,
      teams.flatMap((t) =>
        t[key].mix.map((action) => ({ team: t.key, action, q: 0 })),
      ),
    );
    if (feasible(immediate, l)) beam.push(immediate);
  }
  return beam.sort(rank)[0];
}
