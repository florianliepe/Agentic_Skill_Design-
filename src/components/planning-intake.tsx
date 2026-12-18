"use client";
import Conversation, { type Profile } from "./workforce-conversation";
import { VoiceAnswer } from "./voice-answer";
import { useState, useRef } from "react";
export type Interview = {
  fte: number;
  hours: number;
  growth: number;
  adoption: number;
  volume: number;
  minutes: number;
};
const fields: [keyof Interview, string, string, number, number][] = [
  ["fte", "How large is the team?", "FTE", 0, 10000],
  [
    "hours",
    "How much productive time is available?",
    "hours / FTE / month",
    40,
    200,
  ],
  [
    "growth",
    "How will demand change by the horizon?",
    "% cumulative",
    -50,
    150,
  ],
  ["adoption", "How often will AI be used?", "% of eligible work", 0, 100],
  ["volume", "How many units are processed today?", "units / month", 0, 100000],
  ["minutes", "How long does each unit take today?", "minutes / unit", 1, 1440],
];
type Props = {
  adopt: import("./discovery-scenarios").Adopt;
  profile: Profile;
  voiceToken?: string;
  scope: string;
  task: string;
  baseline: Interview;
  apply: (data: Interview) => void;
  download: (name: string, body: string) => void;
};
export default function InterviewForm({
  profile,
  adopt,
  voiceToken,
  scope,
  task,
  baseline,
  apply,
  download,
}: Props) {
  const [draft, set] = useState<Interview | null>(null),
    [notes, note] = useState(""),
    [review, show] = useState(false),
    [confirmed, confirm] = useState(false);
  const [chat, toggle] = useState(false);
  const [locked, lock] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const [base, B] = useState(baseline);
  const stale = fields.some(([k]) => base[k] !== baseline[k]);
  function start() {
    toggle(false);
    set(baseline);
    B(baseline);
    show(false);
    confirm(false);
    note("");
  }
  function markdown() {
    if (!draft) return;
    const out = [
      "# Planning interview",
      "",
      scope,
      "",
      "Task · " + task,
      "",
      confirmed ? "Confirmed for this simulation" : "Draft for review",
      "",
      new Date().toISOString(),
      "",
      "| Question | Unit | Previous | Proposed |",
      "| --- | --- | --- | --- |",
      ...fields.map(
        ([k, q, u]) =>
          "| " + q + " | " + u + " | " + base[k] + " | " + draft[k] + " |",
      ),
      "",
      "## Evidence and assumptions",
      "",
      ...notes.split(/\r?\n/).map((x) => "    " + x),
    ];
    download("planning-interview.md", out.join("\n"));
  }
  if (!draft)
    return (
      <button className="secondary" onClick={start}>
        Guided intake
      </button>
    );
  if (chat && voiceToken)
    return (
      <Conversation
        adopt={adopt}
        token={voiceToken}
        profile={profile}
        baseline={baseline}
        fields={fields}
        apply={apply}
        download={download}
        close={() => {
          toggle(false);
          set(null);
        }}
      />
    );
  return (
    <section className="wi-box wp-interview">
      <div className="wi-head">
        <h2>
          {confirmed
            ? "Applied to this simulation"
            : review
              ? "Review interview"
              : "Planning interview"}
        </h2>
        {voiceToken && !review && (
          <button
            type="button"
            className="secondary"
            disabled={locked}
            onClick={() => {
              if (
                window.confirm(
                  "Start a new conversation? This replaces any unsubmitted form answers.",
                )
              )
                toggle(true);
            }}
          >
            Interview agent
          </button>
        )}
        <button
          className="text-button"
          onClick={() => {
            set(null);
            note("");
          }}
        >
          {confirmed ? "Close" : "Cancel"}
        </button>
      </div>
      <p>
        {scope} · {task}
      </p>
      <p>
        FTE applies to this home team. Volume and time apply to the selected
        task. Productive hours, growth and adoption are shared planning
        assumptions. Baseline profiles and donor rosters stay unchanged.
      </p>
      {!review ? (
        <form
          ref={form}
          onSubmit={(e) => {
            e.preventDefault();
            if (locked) return;
            const fd = new FormData(e.currentTarget);
            set(
              Object.fromEntries(
                fields.map(([k]) => [
                  k,
                  Number(String(fd.get(k)).replace(",", ".")),
                ]),
              ) as Interview,
            );
            show(true);
          }}
        >
          {voiceToken && (
            <VoiceAnswer
              questions={fields}
              token={voiceToken}
              lock={lock}
              onUse={(field, value) => {
                const input = form.current?.elements.namedItem(field);
                if (input instanceof HTMLInputElement)
                  input.value = String(value);
              }}
            />
          )}
          <div className="wi-questions">
            {fields.map(([k, q, u, min, max]) => (
              <label key={k}>
                {q}
                <input
                  required
                  type={k === "fte" ? "text" : "number"}
                  inputMode="decimal"
                  pattern={
                    k === "fte"
                      ? "([0-9]{1,4}([.,][0-9]{1,2})?|10000)"
                      : undefined
                  }
                  title={
                    k === "fte"
                      ? "0 to 10,000 FTE, up to two decimals"
                      : undefined
                  }
                  name={k}
                  defaultValue={draft[k]}
                  min={min}
                  max={max}
                />
                {u}
              </label>
            ))}
          </div>
          <label>
            Evidence, uncertainty and follow-up questions
            <textarea
              value={notes}
              onChange={(e) => note(e.target.value)}
              maxLength={3000}
              placeholder="Use aggregate information only. Avoid names and employee records."
            />
          </label>
          <button className="primary" type="submit" disabled={locked}>
            Review inputs
          </button>
        </form>
      ) : (
        <>
          <div className="wp-compare">
            <table>
              <thead>
                <tr>
                  <th>Planning input</th>
                  <th>Previous</th>
                  <th>Proposed</th>
                  <th>Unit</th>
                </tr>
              </thead>
              <tbody>
                {fields.map(([k, q, u]) => (
                  <tr key={k}>
                    <th>{q}</th>
                    <td>{base[k]}</td>
                    <td data-fit={draft[k] !== base[k] ? "near" : "met"}>
                      {draft[k]}
                    </td>
                    <td>{u}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>{notes}</p>
          {stale && !confirmed && (
            <p role="alert">
              Inputs changed since this interview began. Restart before
              applying.
            </p>
          )}
          <div className="actions">
            {!confirmed && (
              <>
                <button
                  className="primary"
                  disabled={stale}
                  onClick={() => {
                    apply(draft);
                    confirm(true);
                  }}
                >
                  Confirm and apply
                </button>
                <button className="secondary" onClick={() => show(false)}>
                  Edit answers
                </button>
              </>
            )}
            <button className="secondary" onClick={markdown}>
              Download interview Markdown
            </button>
            {(confirmed || stale) && (
              <button className="text-button" onClick={start}>
                Start again
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
