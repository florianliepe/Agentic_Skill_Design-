import type { WorkGroup, WorkItem } from "./workforce-tasks";
import { scenarios, type Settings } from "./workforce-planner";
export const names = ["Build", "Buy", "Borrow", "Bot", "Retain"] as const;
export type Action = (typeof names)[number];
export const priorities = ["Internal expertise", "Flexibility", "Continuity"];
export type Lever = {
  lead: number;
  setup: number;
  monthly: number;
  ratings: number[];
};
export const levers: Record<Action, Lever> = {
  Build: { lead: 3, setup: 9000, monthly: 2000, ratings: [5, 3, 4] },
  Buy: { lead: 4, setup: 12000, monthly: 8200, ratings: [4, 2, 4] },
  Borrow: { lead: 1, setup: 1000, monthly: 0, ratings: [2, 5, 2] },
  Bot: { lead: 2, setup: 16000, monthly: 0, ratings: [3, 5, 3] },
  Retain: { lead: 1, setup: 3000, monthly: 1200, ratings: [5, 2, 5] },
};
export const assumptions = { risk: 8, protect: 75, build: 0.75, buy: 1 };
export function evaluateOptions(
  group: WorkGroup,
  groups: WorkGroup[],
  items: WorkItem[],
  settings: Settings,
  base: number,
  inputs: typeof assumptions,
  terms: typeof levers,
  weights: number[],
  mix: Action[],
) {
  const { hours, horizon, rate, transferRate, aiCost } = settings;
  const memo = new Map<string, ReturnType<typeof scenarios>[number]>();
  const run = (bot: boolean, borrow: boolean, retain: boolean) => {
    const key = [bot, borrow, retain].join("/");
    const cached = memo.get(key);
    if (cached) return cached;
    const loss =
      (inputs.risk / 100) * (1 - (retain ? inputs.protect / 100 : 0));
    const all = scenarios(
      { ...group, fte: group.fte * (1 - loss) },
      groups,
      items,
      {
        ...settings,
        growth: base === 0 ? 0 : settings.growth,
        adoption: bot ? settings.adoption : 0,
      },
    );
    const plan = all[borrow ? 3 : bot ? 2 : 1];
    memo.set(key, plan);
    return plan;
  };
  const before = run(base >= 2, base === 3, false);
  const disabled = (a: Action) =>
    (a === "Bot" && base >= 2) || (a === "Borrow" && base === 3);
  function result(name: string, selection: Action[]) {
    const chosen = names.filter((a) => selection.includes(a) && !disabled(a));
    const setup = chosen.reduce((n, a) => n + terms[a].setup, 0);
    const lead = Math.max(0, ...chosen.map((a) => terms[a].lead));
    let operating = 0,
      bridge = 0,
      ongoing = 0,
      gap = before.gap,
      moved = 0;
    for (let m = 1; m <= horizon; m++) {
      const active = chosen.filter((a) => m > terms[a].lead);
      const bot = base >= 2 || active.includes("Bot");
      const plan = run(
        bot,
        base === 3 || active.includes("Borrow"),
        active.includes("Retain"),
      );
      const supply =
        hours *
        ((active.includes("Build") ? inputs.build : 0) +
          (active.includes("Buy") ? inputs.buy : 0));
      gap = Math.max(0, plan.gap - supply);
      moved = Math.min(plan.moved, Math.max(0, plan.gap + plan.moved - supply));
      operating +=
        active.reduce((n, a) => n + terms[a].monthly, 0) +
        moved * transferRate +
        (bot && settings.adoption > 0 ? aiCost : 0);
      if (m <= lead) bridge += gap * rate;
      else ongoing += gap * rate;
    }
    const ratings = weights.map(
      (_, i) =>
        chosen.reduce((n, a) => n + terms[a].ratings[i], 0) /
        (chosen.length || 1),
    );
    const fit = chosen.length
      ? Math.round(
          (20 * ratings.reduce((sum, v, i) => sum + v * weights[i], 0)) /
            weights.reduce((x, y) => x + y, 0),
        )
      : null;
    return {
      name,
      chosen,
      setup,
      operating,
      bridge,
      ongoing,
      total: setup + operating + bridge + ongoing,
      lead,
      fit,
      gap,
      moved,
      covered: before.gap - gap,
    };
  }
  return {
    before,
    disabled,
    reference: result("Existing plan", []),
    options: names.map((a) => result(a, [a])),
    mix: result("Selected mix", mix),
  };
}
