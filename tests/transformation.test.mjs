import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { profiles, demoRows } from "../src/lib/workforce.mjs";
const code = await build({
  entryPoints: ["src/lib/transformation.ts"],
  write: false,
  format: "esm",
  bundle: true,
});
const { sample, portfolio, team, validate, schedule } = await import(
  "data:text/javascript;base64," +
    Buffer.from(code.outputFiles[0].contents).toString("base64")
);
const groups = profiles(demoRows());
test("Portfolio aggregates each team and its baseline activities once", () => {
  const p = sample(groups),
    a = portfolio(p, groups);
  assert.equal(a.teams.length, 3);
  assert.equal(a.teams[0].work.length, 5);
  p.entries.push({ ...p.entries[0], id: "copy", active: false });
  assert.deepEqual(
    portfolio(JSON.parse(JSON.stringify(p)), groups).teams,
    a.teams,
  );
  p.entries.at(-1).active = true;
  assert.throws(() => validate(p, groups), /one interview/);
});
test("Prerequisites use longest path, detect cycles and propagate blocks", () => {
  const p = sample(groups);
  assert.equal(schedule(p.entries).get("D4"), 5);
  p.entries[0].blocked = true;
  assert.equal(schedule(p.entries).get("D4"), Infinity);
  p.manual[team(p.entries[0])] = ["Bot"];
  assert.equal(portfolio(p, groups).teams[0].chosen.end.effect.Bot, 0);
  p.entries[0].after = ["D4"];
  assert.throws(() => schedule(p.entries), /Circular/);
});
test("Planning conflicts and invalid imports fail closed", () => {
  const p = sample(groups);
  p.entries[0].hours = 100;
  assert.throws(() => portfolio(p, groups), /Conflicting/);
  for (const bad of [
    { horizon: 9 },
    { deadline: 0 },
    { manual: { fake: ["Bot"] } },
    { entries: [{ ...p.entries[0], after: ["fake"] }] },
  ])
    assert.throws(() => validate({ ...p, ...bad }, groups));
});
test("No capacity credited during lead time, manual choices and costs remain auditable", () => {
  const p = sample(groups);
  p.manual[team(p.entries[0])] = ["Build", "Buy", "Retain", "Bot", "Borrow"];
  const t = portfolio(p, groups).teams[0];
  assert.equal(t.chosen.months[0].gap, t.reference.months[0].gap);
  assert(t.chosen.cost >= t.chosen.bridge + t.chosen.setup + t.chosen.ongoing);
  assert(t.chosen.end.effect.Retain <= t.fte * 0.061 * t.hours);
  assert(t.best.due <= t.reference.due + 1e-6);
  assert.equal(t.chosen.months[1].effect.Bot, 0);
});
test("Shared donors never lend more than the reserved pool", () => {
  const p = sample(groups);
  p.entries = [p.entries[0], { ...p.entries[0], id: "a", site: "Munich" }];
  for (const x of p.entries) {
    p.manual[team(x)] = ["Borrow"];
    x.fte = 0;
  }
  const donor = groups.find(
    (g) => g.role === p.entries[0].role && g.location === "Hamburg",
  );
  const sum = portfolio(p, groups).teams.reduce(
    (s, t) => s + t.chosen.end.effect.Borrow,
    0,
  );
  assert(sum > 0 && sum <= donor.fte * 120 * 0.05 + 1e-6);
});
