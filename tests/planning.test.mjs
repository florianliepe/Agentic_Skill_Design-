import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { profiles, demoRows } from "../src/lib/workforce.mjs";
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/lib/workforce-options';export * from './src/lib/workforce-tasks';export * from './src/lib/workforce-planner';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: "esm",
  write: false,
});
const { tasksFor, scenarios, defaults, evaluateOptions, levers, assumptions } =
  await import(
    "data:text/javascript;base64," +
      Buffer.from(bundle.outputFiles[0].contents).toString("base64")
  );
const groups = profiles(demoRows()),
  home = groups[3],
  tasks = tasksFor(home);
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, a + " != " + b);
test("All 24 groups balance capacity without counting transfers twice", () => {
  for (const g of groups) {
    const items = tasksFor(g);
    assert.equal(items.length, 5);
    for (const x of scenarios(g, groups, items, defaults)) {
      close(x.raw - x.gross + x.review, x.need);
      close(x.need, x.local + x.moved + x.gap);
      close(x.unused + x.local, x.capacity);
      close(x.gap / defaults.hours, x.fte);
      close(
        x.pools.reduce((n, p) => n + p.used, 0),
        x.moved,
      );
      for (const d of x.pools) assert.ok(d.used <= d.free + 1e-8);
      assert.equal(x.rows[4].moved, 0);
      assert.equal(x.rows[4].gross, 0);
      for (const r of x.rows) if (!r.qualified) assert.equal(r.local, 0);
    }
  }
});
test("No adoption, no spare hours, no benefit or extra AI charge", () => {
  const [, growth, ai, cross] = scenarios(home, groups, tasks, {
    ...defaults,
    adoption: 0,
    spare: 0,
  });
  close(growth.cost, ai.cost);
  close(cross.cost, ai.cost);
  close(cross.moved, 0);
});
test("Review overhead can outweigh gross benefits and missing skills block assignment", () => {
  const [, growth, ai, cross] = scenarios(
    home,
    groups,
    [
      {
        ...tasks[0],
        skill: "Absent",
        minutes: 60,
        volume: 100,
        review: 45,
        potential: 50,
      },
    ],
    { ...defaults, adoption: 100 },
  );
  close(growth.need, 120);
  close(ai.need, 150);
  close(cross.skillGap, 150);
  close(cross.moved, 0);
  close(cross.cost, 150 * 85 + 3000);
});
test("Local and borrowed capacity are capped across competing tasks", () => {
  const [, growth, ai, cross] = scenarios(home, groups, tasks, defaults);
  assert.ok(growth.need > ai.need);
  assert.ok(cross.moved > 0);
  close(cross.cost, cross.gap * 85 + cross.moved * 55 + 3000);
  console.log("Demo hours", growth.gap, ai.gap, cross.gap, cross.moved);
});

const evaluate = (mix, base = 1, risk = 8, terms = levers, config = {}) =>
  evaluateOptions(
    home,
    groups,
    tasks,
    { ...defaults, ...config },
    base,
    { ...assumptions, risk },
    terms,
    [4, 3, 3],
    mix,
  );
test("Totals cover every month including launch and lead beyond horizon", () => {
  const { reference, mix } = evaluate(["Buy"]);
  close(reference.total, reference.gap * 85 * 12);
  close(mix.bridge, reference.gap * 85 * 4);
  close(mix.total, 12000 + 8200 * 8 + mix.bridge + mix.gap * 85 * 8);
  const late = evaluate(["Buy"], 1, 8, {
    ...levers,
    Buy: { ...levers.Buy, lead: 24 },
  });
  close(late.mix.total, reference.total + 12000);
  close(late.mix.gap, reference.gap);
});
test("Retain only protects risk and included options cannot be charged twice", () => {
  const safe = evaluate(["Retain"], 1, 0);
  close(safe.mix.covered, 0);
  const exposed = evaluate(["Retain"]);
  close(exposed.mix.covered, 9 * 120 * 0.08 * 0.75);
  const existing = evaluate(["Borrow", "Bot"], 3);
  close(existing.mix.total, existing.reference.total);
  assert.equal(existing.mix.fit, null);
});
test("Mix accounts for staggered delivery, qualified transfers and fit weights", () => {
  const { mix, reference, options } = evaluate(["Build", "Borrow"]);
  assert.equal(mix.lead, 3);
  close(mix.gap, Math.max(0, options[2].gap - 90));
  close(mix.bridge, reference.gap * 85 + 2 * options[2].gap * 85);
  assert.equal(options[0].fit, 82);
  assert.equal(mix.fit, 70);
  const full = evaluate(["Buy", "Build", "Bot", "Borrow", "Retain"]);
  close(full.mix.gap, 0);
  close(full.mix.moved, 0);
});
