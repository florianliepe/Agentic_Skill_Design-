import test from "node:test";
import assert from "node:assert/strict";
import {
  profiles,
  compare,
  demoRows,
  markdown,
  parseMarkdown,
  reportFile,
} from "../src/lib/workforce.mjs";
test("Markdown round trip counts FTE once per group", () => {
  const rows = demoRows(),
    groups = profiles(parseMarkdown(markdown(rows)));
  assert.deepEqual(groups, profiles(rows));
  assert.equal(groups.length, 24);
  assert.equal(groups[0].fte, 6);
  assert.equal(groups[0].skills.length, 20);
});
test("weighted thresholds, unknowns, no invented gain above target", () => {
  const skills = [
    { skill: "A", current: 2, target: 3, weight: 2 },
    { skill: "B", current: 4, target: 2, weight: 1 },
    { skill: "C", current: null, target: 1, weight: 3 },
  ];
  const r = compare({ skills }, skills, 1);
  assert.equal(r.now, 33);
  assert.equal(r.scenario, 100);
  assert.equal(r.coverage, 50);
  assert.deepEqual(
    r.cells.map((c) => c.future),
    [3, 4, null],
  );
  assert.equal(compare({ skills: [] }, skills, 2).scenario, null);
});
test("reject inconsistent totals, skill duplication and bad ratings", () => {
  const [a, b] = demoRows();
  assert.throws(() => profiles([a, a]));
  for (const [i, v] of [
    [4, "15"],
    [7, "0"],
    [8, "5"],
    [9, "4"],
    [0, "=1"],
  ]) {
    const row = [...b];
    row[i] = v;
    assert.throws(() => profiles([a, row]));
  }
});
test("reports escape markup and spreadsheet formulas", () => {
  assert.ok(
    !reportFile(["x"], [["<script>"]], true, "<b>").includes("<script>"),
  );
  assert.ok(reportFile(["x"], [["=2"]], false, "").includes("'=2"));
});
