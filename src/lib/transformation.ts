import { validLimits, type Limits } from "./roadmap";
import { tasksFor, type WorkGroup } from "./workforce-tasks";
import { defaults } from "./workforce-planner";
import { assumptions, levers, names, type Action } from "./workforce-options";
import type { Inputs } from "./discovery-impact";

export type Entry = Inputs & {
  skill?: string;
  transferable?: boolean;
  groupId?: string;
  taskName?: string;
  id: string;
  role: string;
  site: string;
  task: number;
  level: number;
  potential: number;
  review: number;
  title: string;
  change: string;
  future: string;
  control: string;
  source: string;
  active: boolean;
  after: string[];
  delay: number;
  blocked: boolean;
};
export type Portfolio = {
  version: 1;
  limits?: Limits;
  horizon: number;
  deadline: number;
  priority: number;
  entries: Entry[];
  manual: Record<string, Action[]>;
};
export const matches = (g: WorkGroup, e: Entry) =>
  g.role === e.role &&
  g.location === e.site &&
  (g.tasks ? g.id === e.groupId : !e.groupId);
export const team = (e: Entry) =>
  e.groupId ? JSON.parse(e.groupId).join(" · ") : e.role + " · " + e.site;
export function fromIntake(groups: WorkGroup[]): Portfolio {
  return {
    ...empty(),
    entries: groups.flatMap((g) =>
      (g.tasks || []).map((t, task) => ({
        id: crypto.randomUUID(),
        groupId: g.id,
        taskName: t.name,
        role: g.role,
        site: g.location,
        task,
        level: t.level,
        potential: t.potential,
        review: t.review,
        title: t.name,
        source: "Workforce intake",
        change: t.name,
        future: t.skill,
        control: t.control,
        active: true,
        after: [],
        delay: 1,
        blocked: false,
        volume: t.volume,
        minutes: t.minutes,
        growth: 20,
        adoption: 65,
        hours: 120,
        fte: g.fte,
      })),
    ),
  };
}
export const slot = (e: Entry) => team(e) + " / " + e.task;
export const empty = (): Portfolio => ({
  version: 1,
  horizon: 12,
  deadline: 6,
  priority: 0,
  entries: [],
  manual: {},
});
export function sample(groups: WorkGroup[]): Portfolio {
  const entries = [
    [3, 0],
    [3, 1],
    [10, 0],
    [10, 3],
    [16, 1],
  ].map(([g, k], i) => {
    const group = groups[g],
      t = tasksFor(group)[k];
    return {
      id: "D" + (i + 1),
      role: group.role,
      site: group.location,
      task: k,
      level: t.level,
      potential: t.potential,
      review: t.review,
      title: "Demo " + (i + 1),
      source: "Synthetic interview",
      change: [
        "Cluster feedback before triage",
        "Draft criteria from approved clusters",
        "Flag missing requirements",
        "Generate regression cases",
        "Suggest entity mappings",
      ][i],
      future: [
        "Data literacy",
        "Acceptance testing",
        "Requirements validation",
        "Test design",
        "Schema validation",
      ][i],
      control: t.control,
      active: true,
      after: [[], ["D1"], ["D2", "D5"], ["D3"], []][i],
      delay: [1, 1, 2, 1, 2][i],
      blocked: false,
      volume: t.volume,
      minutes: t.minutes,
      growth: 20,
      adoption: 65,
      hours: 120,
      fte: group.fte,
    };
  });
  return { ...empty(), entries };
}
export function schedule(entries: Entry[]) {
  const byId = new Map(entries.map((e) => [e.id, e])),
    seen = new Set<string>(),
    ready = new Map<string, number>();
  const visit = (id: string): number => {
    if (ready.has(id)) return ready.get(id)!;
    if (seen.has(id))
      throw Error("Circular dependency. Choose another prerequisite.");
    const e = byId.get(id);
    if (!e) throw Error("Missing prerequisite.");
    seen.add(id);
    const start = Math.max(0, ...e.after.map(visit));
    const month = e.active && !e.blocked ? start + e.delay : Infinity;
    seen.delete(id);
    ready.set(id, month);
    return month;
  };
  entries.forEach((e) => visit(e.id));
  return ready;
}
export function validate(p: Portfolio, groups: WorkGroup[]) {
  const num = (x: number, min: number, max: number) =>
    Number.isInteger(x) && x >= min && x <= max;
  const unique = (a: unknown[]) => new Set(a).size === a.length;
  const invalid = () => {
    throw Error(
      "Invalid portfolio. Check version, roles, units and dependencies.",
    );
  };
  if (
    p?.version !== 1 ||
    ![12, 24, 60].includes(p.horizon) ||
    !num(p.deadline, 1, p.horizon) ||
    !num(p.priority, 0, 2) ||
    (p.limits !== undefined && !validLimits(p.limits, p.horizon)) ||
    !Array.isArray(p.entries) ||
    p.entries.length > 100 ||
    !unique(p.entries.map((e) => e.id)) ||
    !p.manual ||
    typeof p.manual !== "object" ||
    Array.isArray(p.manual)
  )
    invalid();
  const active = new Set<string>();
  for (const e of p.entries) {
    const group = groups.find((g) => matches(g, e));
    const task = group && tasksFor(group)[e.task];
    if (
      !task ||
      (!group?.tasks &&
        (e.groupId !== undefined ||
          e.skill !== undefined ||
          e.transferable !== undefined)) ||
      (e.skill !== undefined &&
        !group?.skills.some((x) => x.skill === e.skill)) ||
      (e.transferable !== undefined && typeof e.transferable !== "boolean") ||
      (group?.tasks && task.name !== e.taskName) ||
      typeof e.id !== "string" ||
      !/^[-a-zA-Z0-9]{1,60}$/.test(e.id) ||
      !num(e.task, 0, 99) ||
      !num(e.level, 1, 4) ||
      !num(e.potential, 0, (task.locked ?? e.task === 4) ? 0 : 100) ||
      !num(e.review, e.potential ? 1 : 0, 1440) ||
      !num(e.volume, 0, 100000) ||
      !num(e.minutes, 1, 1440) ||
      !num(e.hours, 40, 200) ||
      !num(e.adoption, 0, 100) ||
      !num(e.growth, -50, 150) ||
      !Number.isFinite(e.fte) ||
      e.fte < 0 ||
      e.fte > 10000 ||
      !num(e.delay, 0, 60) ||
      typeof e.active !== "boolean" ||
      typeof e.blocked !== "boolean" ||
      !Array.isArray(e.after) ||
      !unique(e.after) ||
      ![e.title, e.change, e.future, e.control, e.source].every(
        (x) => typeof x === "string" && x.length <= 600 && x.trim(),
      )
    )
      invalid();
    if (e.active) {
      if (active.has(slot(e)))
        throw Error("Select only one interview per activity.");
      active.add(slot(e));
    }
  }
  for (const [k, v] of Object.entries(p.manual))
    if (
      !p.entries.some((e) => team(e) === k) ||
      !Array.isArray(v) ||
      !unique(v) ||
      !v.every((x) => names.includes(x))
    )
      invalid();
  schedule(p.entries);
  return p;
}

export function portfolio(p: Portfolio, groups: WorkGroup[]) {
  validate(p, groups);
  const active = p.entries.filter((e) => e.active),
    ready = schedule(p.entries),
    keys = [...new Set(active.map(team))];
  const weights = [0, 1, 2].map((i) => (i === p.priority ? 6 : 2));
  const fit = (a: Action) =>
    levers[a].ratings.reduce((sum, r, i) => sum + r * weights[i] * 2, 0);
  const teams = keys.map((key) => {
    const rows = active.filter((e) => team(e) === key),
      first = rows[0];
    const group = groups.find((g) => matches(g, first))!;
    const { hours, fte, growth } = first;
    if (
      rows.some(
        (e) => e.hours !== hours || e.fte !== fte || e.growth !== growth,
      )
    )
      throw Error(
        "Conflicting capacity or growth for " +
          key +
          ". Align team assumptions before comparing.",
      );
    const siblings = new Set(
      active.filter((e) => e.role === group.role).map(team),
    ).size;
    const donors = groups.filter(
      (g) =>
        g.location !== group.location &&
        g.role === group.role &&
        !active.some((e) => matches(g, e)),
    );
    const work = tasksFor(group).map((t, index) => {
      const e = rows.find((x) => x.task === index);
      const units = (e?.volume ?? t.volume) * (1 + growth / 100),
        minutes = e?.minutes ?? t.minutes;
      const raw = (units * minutes) / 60;
      const saving =
        e && e.potential
          ? (((units * e.adoption) / 100) *
              ((minutes * e.potential) / 100 - e.review)) /
            60
          : 0;
      const start = e
        ? Math.max(levers.Bot.lead, ready.get(e.id)!) + 1
        : Infinity;
      return {
        t: {
          ...t,
          skill: e?.skill ?? t.skill,
          transferable: e?.transferable ?? t.transferable,
        },
        e,
        raw,
        saving,
        start,
      };
    });
    const available = (g: WorkGroup, skill: string, level: number) =>
      (g.skills.find((s) => s.skill === skill)?.current ?? 0) >= level;
    function evaluate(mix: Action[]) {
      const setup = mix.reduce((s, a) => s + levers[a].setup, 0);
      let cost = setup,
        bridge = 0,
        ongoing = 0,
        fitSum = 0,
        weight = 0;
      const months = Array.from({ length: p.horizon }, (_, i) => {
        const m = i + 1,
          on = (a: Action) => mix.includes(a) && m > levers[a].lead;
        const protectedFte = on("Retain")
          ? (fte * assumptions.risk * assumptions.protect) / 10000
          : 0;
        let local = hours * (fte * (1 - assumptions.risk / 100) + protectedFte);
        const pools = donors.map(
          (d) => (d.fte * defaults.hours * defaults.spare) / 100 / siblings,
        );
        let need = 0,
          borrowed = 0,
          gap = 0,
          saved = 0,
          skillGap = 0;
        const blocks = work
          .map(({ t, e, raw, saving, start }) => {
            const live = on("Bot") && m >= start && saving > 0;
            const effort = raw - (live ? saving : 0),
              level = live && e ? e.level : t.level;
            need += effort;
            saved += raw - effort;
            const eligible = donors
              .map((d, j) =>
                t.transferable && available(d, t.skill, level) ? j : -1,
              )
              .filter((j) => j >= 0);
            return {
              effort,
              eligible,
              qualified: available(group, t.skill, level),
            };
          })
          .sort((a, b) => a.eligible.length - b.eligible.length);
        for (const b of blocks) {
          const used = b.qualified ? Math.min(local, b.effort) : 0;
          local -= used;
          let left = b.effort - used;
          if (!b.qualified) skillGap += left;
          if (on("Borrow"))
            for (const j of b.eligible) {
              const moved = Math.min(left, pools[j]);
              pools[j] -= moved;
              left -= moved;
              borrowed += moved;
            }
          gap += left;
        }
        const built = on("Build")
          ? Math.min(gap, hours * assumptions.build)
          : 0;
        const bought = on("Buy")
          ? Math.min(gap - built, hours * assumptions.buy)
          : 0;
        gap = Math.max(0, gap - built - bought);
        const effect = {
          Build: built,
          Buy: bought,
          Borrow: borrowed,
          Bot: saved,
          Retain: Math.min(
            protectedFte * hours,
            Math.max(0, protectedFte * hours - local),
          ),
        };
        for (const a of mix) {
          fitSum += effect[a] * fit(a);
          weight += effect[a];
        }
        const uncovered = gap * defaults.rate;
        if (m < p.deadline) bridge += uncovered;
        else ongoing += uncovered;
        const operating =
          borrowed * defaults.transferRate +
          mix.reduce((s, a) => s + (on(a) ? levers[a].monthly : 0), 0) +
          (on("Bot") ? defaults.aiCost : 0);
        cost += uncovered + operating;
        return {
          operating,
          uncovered,
          gap: gap / hours,
          need: need / hours,
          skillGap: skillGap / hours,
          effect,
        };
      });
      return {
        mix,
        months,
        cost,
        setup,
        bridge,
        ongoing,
        fit: weight ? Math.round(fitSum / weight) : 0,
        due: months[p.deadline - 1].gap,
        end: months[p.horizon - 1],
      };
    }
    const candidates = Array.from({ length: 32 }, (_, mask) =>
      evaluate(names.filter((_, i) => mask & (1 << i))),
    );
    const reference = candidates[0];
    const best = candidates
      .filter((r) => r.mix.every((a) => r.months.some((m) => m.effect[a] > 0)))
      .sort(
        (a, b) =>
          Math.round((a.due - b.due) * 1e6) ||
          Math.round((a.end.gap - b.end.gap) * 1e6) ||
          b.fit - a.fit ||
          a.cost - b.cost,
      )[0];
    const chosen = p.manual[key] ? evaluate(p.manual[key]) : best;
    return { key, work, rows, fte, hours, reference, best, chosen, candidates };
  });
  return { teams, ready };
}
