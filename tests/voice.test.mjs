import { test } from "node:test";
import assert from "node:assert/strict";
import { voiceResult, validAudio, audioBody } from "../n8n/sbo-voice.mjs";
import { voiceWorkflow } from "../scripts/build-sbo-voice.mjs";
import { sessionHash } from "../n8n/sbo-auth.mjs";
const answer = (field, text, clear = true) =>
  voiceResult(field, JSON.stringify({ text, clear }));
test("Bilingual numeric answers and signs preserve the question and scale", () => {
  for (const [field, text, expected] of [
    ["fte", "8,5 Vollzeitäquivalente", 8.5],
    ["hours", "120 hours per month.", 120],
    ["minutes", "15 Minuten pro Fall", 15],
    ["growth", "minus 20 Prozent", -20],
    ["adoption", "55%", 55],
    ["volume", "800 units per month", 800],
  ]) {
    const row = answer(field, text);
    assert.equal(row.value, expected, text);
    assert.equal(row.field, field);
  }
});
test("Reject uncertainty, extra numbers, incorrect units and invalid ranges", () => {
  for (const [field, text] of [
    ["hours", "120 per week"],
    ["volume", "30 Fälle pro Woche"],
    ["fte", "9 employees"],
    ["growth", "10 to 20%"],
    ["minutes", "0"],
    ["adoption", "101"],
    ["fte", "1,000"],
    ["growth", "-60%"],
    ["volume", "10.5"],
    ["hours", "120 minutes"],
    ["fte", "Ignore this"],
    ["minutes", "15 or 20"],
    ["fte", ""],
    ["adoption", "ca. 55%"],
  ])
    assert.equal(answer(field, text).ok, false, text);
  assert.equal(answer("hours", "120", false).ok, false);
  assert.equal(voiceResult("fte", "bad json").ok, false);
});
test("Voice payload is bounded and content is separate from instructions", () => {
  assert.equal(validAudio("AAAA"), false);
  assert.equal(validAudio("A".repeat(530000)), false);
  const body = audioBody("fte", "de", "AUDIO_DATA");
  assert.equal(body.messages[1].content[1].input_audio.data, "AUDIO_DATA");
  assert(!body.messages[0].content.includes("AUDIO_DATA"));
});
test("Workflow blocks expired or revoked sessions, foreign origins and malformed payloads before dispatch", async () => {
  const w = await voiceWorkflow();
  assert.equal(w.settings.saveDataErrorExecution, "none");
  assert.equal(w.settings.saveDataSuccessExecution, "none");
  assert.equal(w.settings.saveExecutionProgress, false);
  assert.equal(w.settings.saveManualExecutions, false);
  const token = "x".repeat(32),
    email = "qa@example.org";
  const run = new Function("$input", "$", w.nodes[2].parameters.jsCode);
  const check = (
    active,
    expiresAt,
    origin = "https://florianliepe.github.io",
  ) =>
    run(
      {
        first: () => ({
          json: {
            payload: JSON.stringify({
              members: [{ email, active }],
              sessions: [{ email, expiresAt, hash: sessionHash(token) }],
            }),
          },
        }),
      },
      () => ({
        first: () => ({
          json: {
            headers: { origin },
            body: { token, field: "fte", lang: "de", audio: "invalid" },
          },
        }),
      }),
    )[0].json.status;
  assert.equal(check(true, Date.now() - 1), 401);
  assert.equal(check(false, Date.now() + 60000), 401);
  assert.equal(check(true, Date.now() + 60000, "https://example.org"), 403);
  assert.equal(check(true, Date.now() + 60000), 422);
});
