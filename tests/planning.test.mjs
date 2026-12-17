import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { profiles, demoRows } from "../src/lib/workforce.mjs";
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/lib/workforce-tasks';export * from './src/lib/workforce-planner';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: "esm",
  write: false,
});
const { tasksFor, scenarios, defaults } = await import(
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
