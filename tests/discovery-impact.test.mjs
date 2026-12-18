import test from "node:test";
import assert from "node:assert/strict";
import { impact } from "../src/lib/discovery-impact.ts";
import { scenarioBody, scenarioResult } from "../n8n/sbo-scenario.mjs";
import { voiceWorkflow } from "../scripts/build-sbo-voice.mjs";
const body = {
  confirmed: true,
  task: "Sort",
  skill: "Data",
  level: 2,
  minutes: 60,
  findings: [
    { topic: "automation", quote: "Sort using AI", source: "private" },
  ],
};
const option = {
  change: "Sort",
  human: "Review",
  future: "Sampling",
  why: "Pilot",
  level: 3,
  potential: 50,
  review: 6,
  refs: [1],
};
const parse = (o, b = body) =>
  scenarioResult(b, JSON.stringify({ options: [o, option] }));
test("Only confirmed excerpts, not notes or credentials, reach the scenario model", () => {
  assert(
    !JSON.stringify(
      scenarioBody({ ...body, token: "private", notes: "private" }),
    ).includes("private"),
  );
  for (const bad of [
    { confirmed: false },
    { findings: [] },
    { level: 5 },
    { minutes: -1 },
    { findings: [{ topic: "unknown", quote: "hi" }] },
  ])
    assert.equal(scenarioBody({ ...body, ...bad }), null);
});
test("Reject ungrounded ids, malformed proposals, excessive savings and review bypass", () => {
  for (const bad of [
    { refs: [2] },
    { refs: [] },
    { review: 0 },
    { potential: 101 },
    { level: 0 },
    { human: "" },
  ])
    assert.equal(parse({ ...option, ...bad }).ok, false);
  assert.equal(parse(option).options[0].potential, 50);
  assert.equal(
    parse(option, {
      ...body,
      findings: [{ topic: "tasks", quote: "We sort." }],
    }).options[0].potential,
    0,
  );
});
test("Growth applies once to all work and only the selected activity earns savings", () => {
  const items = [
    { volume: 10, minutes: 10 },
    { volume: 100, minutes: 60 },
  ];
  const v = {
    volume: 100,
    minutes: 60,
    adoption: 50,
    growth: 20,
    hours: 120,
    fte: 1,
  };
  const r = impact(items, 0, v, option);
  assert.equal(r.gross, 30);
  assert.equal(r.reviewHours, 6);
  assert.equal(r.total, 1.8);
  assert.equal(r.shortfall, 0.8);
  assert.equal(r.delta, -0.2);
  assert.equal(impact(items, 0, { ...v, adoption: 0 }, option).total, 2);
  assert.equal(impact(items, 0, v, { ...option, review: 60 }).delta, 0.25);
  assert.equal(
    impact([...items, ...items, ...items], 4, v, option).assisted,
    0,
  );
});
test("Scenario workflow is separate and execution saving is disabled", async () => {
  const w = await voiceWorkflow("scenario");
  assert.equal(w.nodes[0].parameters.path, "agentic-skill-design-scenario-v1");
  assert.equal(w.settings.saveDataErrorExecution, "none");
  assert.equal(w.settings.saveDataSuccessExecution, "none");
});

import { reportFile } from "../src/lib/workforce.mjs";
test("CSV preserves numeric deltas and protects formula-like text", () => {
  const csv = reportFile(["value"], [[-0.58], ["-1+2"]], false, "Test");
  assert.ok(csv.includes('"-0.58"'));
  assert.ok(csv.includes("'" + "-1+2"));
});
