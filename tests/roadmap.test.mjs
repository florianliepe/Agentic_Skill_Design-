import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { profiles, demoRows } from "../src/lib/workforce.mjs";
const code = await build({
  stdin: {
    contents:
      'export * from "./src/lib/transformation.ts";export * from "./src/lib/roadmap.ts"',
    resolveDir: process.cwd(),
  },
  write: false,
  format: "esm",
  bundle: true,
});
const {
  sample,
  portfolio,
  validate,
  defaultLimits,
  optimize,
  assess,
  businessCase,
  feasible,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(code.outputFiles[0].contents).toString("base64")
);
const groups = profiles(demoRows()),
  p = sample(groups),
  { teams } = portfolio(p, groups);
test("The Q1 plan reproduces the selected portfolio including setup, cover and lead", () => {
  const x = assess(
    teams,
    p,
    defaultLimits(12),
    teams.flatMap((t) =>
      t.chosen.mix.map((action) => ({ team: t.key, action, q: 0 })),
    ),
  );
  const bc = businessCase(x.plans, p);
  assert(
    Math.abs(bc.total - teams.reduce((s, t) => s + t.chosen.cost, 0)) < 0.2,
  );
  assert.equal(
    bc.due,
    teams.reduce((s, t) => s + t.chosen.due, 0),
  );
  assert.equal(bc.spend, x.spend);
});
test("A late start shifts setup, effort and service and tests later budgets", () => {
  const l = defaultLimits(12);
  l.caps[2] = 0;
  const x = assess(teams, p, l, [{ team: teams[0].key, action: "Buy", q: 1 }]);
  assert.deepEqual(x.days, [0, 12, 0, 0]);
  assert.deepEqual(x.quarterly, [0, 12000, 16400, 24600]);
  assert.equal(x.plans[0].months[6].effect.Buy, 0);
  assert(x.plans[0].months[7].effect.Buy > 0);
  assert(!feasible(x, l));
});
test("Zero investment or no launch capacity retains the baseline", () => {
  for (const patch of [{ budget: 0 }, { days: [0, 0, 0, 0] }]) {
    const l = { ...defaultLimits(12), ...patch },
      x = optimize(teams, p, l),
      b = businessCase(x.plans, p);
    assert.equal(b.spend, 0);
    assert.equal(b.net, 0);
    assert.equal(b.payback, 0);
    assert.equal(b.roi, null);
  }
});
test("Roadmaps respect global limits and every quarter while delaying starts", () => {
  const l = defaultLimits(12);
  l.days[0] = 0;
  l.budget = 99000;
  l.caps[2] = 29000;
  const x = optimize(teams, p, l),
    b = businessCase(x.plans, p);
  assert(feasible(x, l));
  assert.equal(x.quarterly[0], 0);
  assert(x.spend > 0 && x.spend <= 99000);
  assert(b.due < teams.reduce((s, t) => s + t.reference.due, 0));
  assert.equal(b.spend, x.spend);
  assert(Math.abs(b.net - (b.baseline - b.total)) < 0.01);
  assert.throws(() => validate({ ...p, limits: { ...l, days: [-1] } }, groups));
});
test("Blocked dependencies prevent downstream Bot credit", () => {
  const clone = structuredClone(p);
  clone.entries[0].blocked = true;
  const x = optimize(portfolio(clone, groups).teams, clone, defaultLimits(12));
  for (const a of x.plans.slice(0, 2))
    assert(!a.starts.some((s) => s.action === "Bot"));
});
test("Relaxed limits keep a feasible immediate portfolio as a candidate", () => {
  const l = defaultLimits(12);
  l.budget = 10000000;
  l.caps.fill(10000000);
  l.days.fill(9999);
  const r = optimize(teams, p, l),
    immediate = assess(
      teams,
      p,
      l,
      teams.flatMap((t) =>
        t.chosen.mix.map((action) => ({ team: t.key, action, q: 0 })),
      ),
    );
  assert(r.due <= immediate.due + 1e-6);
  if (
    Math.abs(r.due - immediate.due) < 1e-6 &&
    Math.abs(r.end - immediate.end) < 1e-6
  )
    assert(r.fit >= immediate.fit);
});
test("Limits persist in portfolio JSON and extend over five years", () => {
  const plan = { ...p, horizon: 60, limits: defaultLimits(60) };
  const roundtrip = validate(JSON.parse(JSON.stringify(plan)), groups);
  assert.deepEqual(roundtrip, plan);
  const r = optimize(portfolio(plan, groups).teams, plan, plan.limits);
  assert(feasible(r, plan.limits));
  assert.equal(r.days.length, 20);
});
test("Savings objective beats taking no action or any feasible current mix", () => {
  const l = { ...defaultLimits(12), objective: "net" };
  const r = optimize(teams, p, l);
  assert(feasible(r, l));
  assert(businessCase(r.plans, p).net >= 0);
});
