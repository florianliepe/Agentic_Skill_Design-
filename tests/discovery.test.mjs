import test from "node:test";
import assert from "node:assert/strict";
import { discoveryBody, discoveryResult } from "../n8n/sbo-discovery.mjs";
import { voiceWorkflow } from "../scripts/build-sbo-voice.mjs";
const body = {
  lang: "en",
  focus: "tasks",
  covered: ["skills"],
  text: "We group feedback. Approval is slow.",
};
test("Discovery sends only current answer and valid topic context", () => {
  const data = JSON.stringify(
    discoveryBody({
      ...body,
      token: "private",
      role: "private",
      history: "private",
    }),
  );
  assert(!data.includes("private"));
  for (const bad of [
    { covered: ["email"] },
    { focus: "staff" },
    { lang: "fr" },
    { audio: "invalid" },
    { text: " " },
    { text: "x".repeat(1601) },
  ])
    assert.equal(discoveryBody({ ...body, ...bad }), null);
});
test("Discovery requires exact evidence and recommends uncovered topics", () => {
  const findings = [
    {
      topic: "tasks",
      quote: "We group feedback.",
      proposal: "Compare manual and assisted grouping.",
    },
    { topic: "bottlenecks", quote: "Approval is slow." },
    { topic: "responsibilities", quote: "Managers approve." },
    { topic: "other", quote: "feedback" },
  ];
  const r = discoveryResult(
    body,
    JSON.stringify({ transcript: "ignore", findings, next: "skills" }),
  );
  assert.equal(r.transcript, body.text);
  assert.deepEqual(
    r.findings.map((x) => x.topic),
    ["tasks", "bottlenecks"],
  );
  assert.equal(r.next, "responsibilities");
  assert.equal(
    discoveryResult(body, JSON.stringify({ findings: [], next: "skills" }))
      .next,
    "tasks",
  );
  assert.equal(discoveryResult(body, "{}").ok, false);
  assert.equal(
    discoveryResult(
      { ...body, text: undefined },
      JSON.stringify({ transcript: " ", findings: [] }),
    ).ok,
    false,
  );
});
test("Discovery is isolated, validates session and never persists execution payloads", async () => {
  const w = await voiceWorkflow("discovery");
  assert.equal(w.nodes[0].parameters.path, "agentic-skill-design-discovery-v1");
  assert.equal(w.settings.saveDataErrorExecution, "none");
  assert.equal(w.settings.saveDataSuccessExecution, "none");
  assert.equal(w.settings.saveManualExecutions, false);
  assert.match(w.nodes[2].parameters.jsCode, /sessionHash/);
  assert.equal(
    w.nodes.filter((x) => x.type === "n8n-nodes-base.httpRequest").length,
    1,
  );
  assert.equal(
    w.nodes[4].parameters.url,
    "https://ai-gateway.eraneos.com/v1/chat/completions",
  );
});
