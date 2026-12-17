import test from "node:test";
import assert from "node:assert/strict";
import { interviewBody, interviewResult } from "../n8n/sbo-interview.mjs";
import { voiceWorkflow } from "../scripts/build-sbo-voice.mjs";
const result = (text, facts, context = {}) =>
  interviewResult({ text, lang: "de", ...context }, JSON.stringify({ facts }));
const fact = (field, value, quote) => ({ field, value, quote });
test("Interview sends only bounded numeric context and the current answer", () => {
  const input = {
    lang: "en",
    text: "15 minutes",
    known: { fte: 8 },
    token: "private",
    notes: "private",
  };
  assert(!JSON.stringify(interviewBody(input)).includes("private"));
  for (const invalid of [
    { known: { name: "Pat" } },
    { audio: "bad" },
    { focus: "email" },
    { text: " " },
    { lang: "es" },
    { known: { hours: 201 } },
  ])
    assert.equal(interviewBody({ ...input, ...invalid }), null);
});
test("Evidence, decimal commas, corrections and focused answers", () => {
  const a = result(
    "8,5 FTE und 120 Stunden pro Monat",
    [fact("fte", 8.5, "8,5 FTE"), fact("hours", 120, "120 Stunden pro Monat")],
    { known: { fte: 9 } },
  );
  assert.equal(a.facts.length, 2);
  assert.equal(a.facts[0].changed, true);
  assert.match(a.question, /Abweichung/);
  assert.equal(
    result("120", [fact("hours", 120, "120")], { focus: "hours" }).facts.length,
    1,
  );
});
test("Invalid units, missing evidence, ambiguity and truncated evidence require clarification", () => {
  for (const [text, facts] of [
    ["120", [fact("hours", 120, "120")]],
    ["40 hours per week", [fact("hours", 40, "40 hours")]],
    ["18 FTE", [fact("fte", 8, "8 FTE")]],
    ["about 8 FTE", [fact("fte", 8, "8 FTE")]],
    ["30 people", [fact("fte", 30, "30 FTE")]],
    [
      "10 FTE or 20 FTE",
      [fact("fte", 10, "10 FTE"), fact("fte", 20, "20 FTE")],
    ],
    ["110%", [fact("adoption", 110, "110%")]],
  ]) {
    const r = result(text, facts);
    assert.deepEqual(r.facts, []);
    assert.equal(r.focus, facts[0].field);
  }
});
test("Isolated interview route with execution persistence off", async () => {
  const w = await voiceWorkflow(true);
  assert.equal(w.nodes[0].parameters.path, "agentic-skill-design-interview-v1");
  assert.equal(w.settings.saveDataErrorExecution, "none");
  assert.equal(w.settings.saveDataSuccessExecution, "none");
  assert.equal(w.settings.saveManualExecutions, false);
});
