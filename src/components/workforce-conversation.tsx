"use client";
import { useEffect, useRef, useState } from "react";
import {
  prompts,
  topics,
  DiscoveryReview,
  discoveryMarkdown,
  type Topic,
  type Finding,
} from "./discovery";
import DiscoveryScenarios, { type Adopt } from "./discovery-scenarios";
import { Collect } from "./transformation";
import { VoiceAnswer } from "./voice-answer";
import { personalApiUrl } from "@/lib/sbo-client";
import { report } from "@/lib/reliability";
import type { Interview } from "./planning-intake";
import type { WorkItem } from "@/lib/workforce-tasks";

type Key = keyof Interview;
type Fact = { field: Key; value: number; quote: string; changed: boolean };
type Turn = {
  transcript: string;
  question: string;
  focus: Key | null;
  facts: Fact[];
  uncertain: Key[];
  channel: string;
};
export type Profile = {
  role: string;
  site: string;
  area: string;
  horizon: number;
  items: WorkItem[];
  selected: number;
};
type Props = {
  adopt: Adopt;
  profile: Profile;
  token: string;
  baseline: Interview;
  fields: [Key, string, string, number, number][];
  apply: (v: Interview) => void;
  download: (name: string, body: string) => void;
  close: () => void;
};
const num = (n: number) => Math.round(n * 100) / 100;
export default function Conversation({
  profile,
  adopt,
  token,
  baseline,
  fields,
  apply,
  download,
  close,
}: Props) {
  const [discovery, mode] = useState(false),
    [subject, select] = useState<Topic>("tasks");
  const [findings, save] = useState<Finding[]>([]),
    [candidates, suggest] = useState<Finding[]>([]);
  const [last, record] = useState(""),
    [next, recommend] = useState<Topic | null>(null);
  const covered = topics.filter((k) => findings.some((x) => x.topic === k));
  function decide(f: Finding, action: "keep" | "quote" | "skip") {
    const updated =
      action === "skip"
        ? findings
        : [...findings, action === "quote" ? { ...f, proposal: "" } : f];
    save(updated);
    suggest(candidates.filter((x) => x !== f));
    if (candidates.length === 1) {
      const missing = topics.filter((k) => !updated.some((x) => x.topic === k));
      select(next && missing.includes(next) ? next : (missing[0] ?? "tasks"));
    }
  }
  const [base] = useState(baseline),
    [snapshot] = useState(profile);
  const [lang, language] = useState("de"),
    [turns, history] = useState<Turn[]>([]),
    [text, type] = useState("");
  const [known, accept] = useState<Partial<Interview>>({}),
    [sources, source] = useState<Partial<Record<Key, string>>>({});
  const [pending, propose] = useState<Fact[]>([]),
    [unresolved, flag] = useState<Key[]>([]);
  const [locked, lock] = useState(false),
    [busy, wait] = useState(false),
    [error, tell] = useState("");
  const [review, check] = useState(false),
    [confirmed, confirm] = useState(false);
  const [evidence, note] = useState(""),
    [open, question] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      request.current?.abort();
    },
    [],
  );
  const current = turns.at(-1),
    task = snapshot.items[snapshot.selected];
  const stale =
    fields.some(([k]) => base[k] !== baseline[k]) ||
    JSON.stringify(profile) !== JSON.stringify(snapshot);
  const values = { ...base, ...known };
  const keys = fields.map((f) => f[0]);
  const remaining = keys.filter(
    (k) => known[k] === undefined || unresolved.includes(k),
  );
  const focus =
    current?.focus && remaining.includes(current.focus) ? current.focus : null;
  const de = lang === "de";
  const label = (k: Key) => fields.find((f) => f[0] === k)![2];
  const opening = de
    ? "Wie groß ist das Team in FTE und wie viele produktive Stunden stehen pro FTE und Monat zur Verfügung?"
    : "How many FTE are on the team and how many productive hours are available per FTE per month?";
  async function send(audio?: string, signal?: AbortSignal) {
    const url = new URL(personalApiUrl);
    const controller = new AbortController();
    request.current = controller;
    const cancel = () => controller.abort();
    signal?.addEventListener("abort", cancel);
    const timeout = setTimeout(cancel, 47000);
    wait(true);
    tell("");
    try {
      if (
        url.origin !== "https://eraneos-agentic-platform.azurewebsites.net" ||
        url.pathname !== "/webhook/agentic-skill-design-auth-v1"
      )
        throw Error();
      const res = await fetch(
        new URL(
          discovery
            ? "agentic-skill-design-discovery-v1"
            : "agentic-skill-design-interview-v1",
          url,
        ),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          redirect: "error",
          signal: controller.signal,
          body: JSON.stringify({
            token,
            lang,
            ...(discovery ? { focus: subject, covered } : { known, focus }),
            ...(audio ? { audio } : { text: text.trim() }),
          }),
        },
      );
      if (res.status === 401) {
        report("Expired", 401);
        return;
      }
      if (!res.ok) throw Error();
      const turn = await res.json();
      if (controller.signal.aborted) return;
      if (discovery) {
        if (
          turn?.ok !== true ||
          typeof turn.transcript !== "string" ||
          !Array.isArray(turn.findings) ||
          !turn.findings.every(
            (x: Finding) =>
              topics.includes(x.topic) &&
              typeof x.quote === "string" &&
              turn.transcript.includes(x.quote) &&
              typeof x.proposal === "string",
          )
        )
          throw Error();
        const proposals = turn.findings.filter(
          (x: Finding) =>
            !findings.some((f) => f.topic === x.topic && f.quote === x.quote),
        );
        record(turn.transcript);
        suggest(
          proposals.map((x: Finding) => ({
            ...x,
            source: (audio ? "Voice" : "Text") + " · " + lang.toUpperCase(),
          })),
        );
        recommend(topics.includes(turn.next) ? turn.next : null);
        if (!proposals.length)
          tell(
            de
              ? "Keine neue Aussage erkannt. Bitte gib ein konkretes Beispiel."
              : "No new finding detected. Give a specific example.",
          );
        if (!audio) type("");
        return;
      }
      if (
        turn?.ok !== true ||
        typeof turn.transcript !== "string" ||
        typeof turn.question !== "string" ||
        !Array.isArray(turn.uncertain) ||
        !turn.uncertain.every((k: Key) => keys.includes(k)) ||
        !Array.isArray(turn.facts) ||
        !turn.facts.every((f: Fact) =>
          fields.some(
            ([k, , , min, max]) =>
              k === f.field &&
              Number.isFinite(f.value) &&
              f.value >= min &&
              f.value <= max &&
              (k === "fte" || Number.isInteger(f.value)) &&
              typeof f.quote === "string" &&
              turn.transcript.includes(f.quote),
          ),
        )
      )
        throw Error();
      history((v) =>
        [...v, { ...turn, channel: audio ? "Voice" : "Text" }].slice(-30),
      );
      propose(turn.facts);
      flag((prev) => Array.from(new Set([...prev, ...turn.uncertain])));
      if (!audio) type("");
    } catch {
      if (!signal?.aborted)
        tell(
          discovery
            ? de
              ? "Bitte mit einem kurzen Beispiel erneut versuchen."
              : "Please retry with a short example."
            : de
              ? "Antwort nicht verarbeitet. Bitte mit Zahl und Einheit erneut versuchen."
              : "Answer unavailable. Retry with a number and unit.",
        );
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", cancel);
      wait(false);
    }
  }
  function resolve(f: Fact, use: boolean) {
    if (use) {
      accept((v) => ({ ...v, [f.field]: f.value }));
      source((v) => ({
        ...v,
        [f.field]: current!.channel + " · " + lang.toUpperCase(),
      }));
      flag((v) => v.filter((k) => k !== f.field));
    }
    propose((v) => v.filter((y) => y.field !== f.field));
  }
  function file() {
    const md = [
      "---",
      "type: workforce-profile",
      "version: 1",
      "status: " + (confirmed ? "confirmed" : "draft"),
      "generated: " + new Date().toISOString(),
      "---",
      "",
      "# " + snapshot.role + " · " + snapshot.site,
      "",
      snapshot.area +
        " · " +
        snapshot.horizon +
        " months · synthetic planning context",
      "",
      "## Workforce assumptions",
      "",
      "| Metric | Baseline | Profile | Unit | Source |",
      "|---|---:|---:|---|---|",
      ...fields.map(
        ([k, , unit]) =>
          "| " +
          k +
          " | " +
          base[k] +
          " | " +
          values[k] +
          " | " +
          unit +
          " | " +
          (sources[k] ?? "Planning baseline") +
          (unresolved.includes(k) ? " (clarify)" : "") +
          " |",
      ),
      "",
      "## Tasks and required skills",
      "",
      "Only the selected task receives interview updates. Other tasks, controls and minimum skill levels come from the planning model.",
      "",
      "| Task | Units/month | Min/unit | Skill | Minimum | Control |",
      "|---|---:|---:|---|---:|---|",
      ...snapshot.items.map(
        (t, i) =>
          "| " +
          t.name +
          (i === snapshot.selected ? " (selected)" : "") +
          " | " +
          (i === snapshot.selected ? values.volume : t.volume) +
          " | " +
          (i === snapshot.selected ? values.minutes : t.minutes) +
          " | " +
          t.skill +
          " | " +
          t.level +
          " | " +
          t.control +
          " |",
      ),
      "",
      ...discoveryMarkdown(findings, task.name),
      "## Capacity check",
      "",
      "- Productive hours per month: " + num(values.fte * values.hours),
      "- Selected task hours per month today: " +
        num((values.volume * values.minutes) / 60),
      "- Selected task hours at horizon before redesign: " +
        num(
          ((values.volume * values.minutes) / 60) * (1 + values.growth / 100),
        ),
      "",
      "## Evidence and sources",
      "",
      ...block(evidence || "No external source supplied."),
      "",
      "## Open questions",
      "",
      ...remaining.map((k) => "- " + fields.find((f) => f[0] === k)![1]),
      ...block(open || (!remaining.length ? "None recorded." : "")),
    ];
    download("workforce-profile.md", md.join("\n"));
  }
  const block = (s: string) => s.split(/\r?\n/).map((x) => "    " + x);
  const lockedForm =
    busy || locked || pending.length > 0 || candidates.length > 0;
  return (
    <section className="wi-box wp-interview agent-intake">
      <div className="wi-head">
        <h2>Interview agent</h2>
        <button
          className="text-button"
          onClick={() => {
            if (
              confirmed ||
              (!turns.length && !last && !text && !open && !evidence) ||
              window.confirm(
                "Clear this interview? Download a profile first if needed.",
              )
            )
              close();
          }}
        >
          {confirmed ? "Close" : "End interview"}
        </button>
      </div>
      <p>
        {snapshot.role} · {snapshot.site} · {task.name} · {snapshot.horizon}{" "}
        months
      </p>
      {confirmed && (
        <p className="callout" role="status">
          {Object.keys(known).length
            ? "Applied to this simulation."
            : "Profile confirmed. Simulation unchanged."}{" "}
          Download the profile before leaving.
        </p>
      )}
      {confirmed && findings.length > 0 && (
        <DiscoveryScenarios
          adopt={adopt}
          token={token}
          profile={snapshot}
          values={values}
          findings={findings}
          sources={sources}
          download={download}
          stale={
            fields.some(([k]) => baseline[k] !== values[k]) ||
            JSON.stringify(profile) !==
              JSON.stringify({
                ...snapshot,
                items: snapshot.items.map((x, i) =>
                  i === snapshot.selected
                    ? { ...x, volume: values.volume, minutes: values.minutes }
                    : x,
                ),
              })
          }
        />
      )}
      {!review && (
        <div className="actions discovery-tabs">
          <button
            className={discovery ? "secondary" : "primary"}
            aria-pressed={!discovery}
            disabled={lockedForm || !!text}
            onClick={() => {
              mode(false);
              tell("");
            }}
          >
            Planning figures
          </button>
          <button
            className={discovery ? "primary" : "secondary"}
            aria-pressed={discovery}
            disabled={lockedForm || !!text}
            onClick={() => {
              mode(true);
              tell("");
            }}
          >
            Workforce discovery · {covered.length}/5
          </button>
        </div>
      )}
      <div className="agent-layout">
        {!review && (
          <div>
            <label>
              Interview language
              <select
                value={lang}
                disabled={lockedForm}
                onChange={(e) => language(e.target.value)}
              >
                <option value="de">Deutsch</option>
                <option value="en">English</option>
              </select>
            </label>
            {!discovery && turns.length > 0 && (
              <details>
                <summary>Conversation · {turns.length} recent answers</summary>
                {turns.map((t, i) => (
                  <div key={i}>
                    <p>{t.transcript}</p>
                    <strong>{t.question}</strong>
                  </div>
                ))}
              </details>
            )}
            {discovery ? (
              <>
                <div className="discovery-topics">
                  {topics.map((k) => (
                    <button
                      key={k}
                      aria-pressed={subject === k}
                      disabled={lockedForm || !!text}
                      onClick={() => {
                        select(k);
                        tell("");
                      }}
                    >
                      {covered.includes(k) ? "✓ " : ""}
                      {prompts[k][0]}
                    </button>
                  ))}
                </div>
                {last && <p>Last answer · {last}</p>}
                {candidates.map((f) => (
                  <div className="agent-proposal" key={f.topic}>
                    <strong>{prompts[f.topic][0]}</strong>
                    <p>“{f.quote}”</p>
                    {f.proposal && (
                      <small>AI scenario experiment · {f.proposal}</small>
                    )}
                    <div className="actions">
                      {f.proposal && (
                        <button
                          className="primary"
                          onClick={() => decide(f, "keep")}
                        >
                          Keep both
                        </button>
                      )}
                      <button
                        className="secondary"
                        onClick={() => decide(f, "quote")}
                      >
                        Evidence only
                      </button>
                      <button
                        className="text-button"
                        onClick={() => decide(f, "skip")}
                      >
                        Skip
                      </button>
                    </div>
                  </div>
                ))}
                {!candidates.length && (
                  <div className="agent-question" aria-live="polite">
                    {covered.length === 5 && (
                      <small>
                        {de
                          ? "Alle Themen erfasst. Prüfe das Profil oder ergänze weitere Beispiele."
                          : "All topics covered. Review the profile or add examples."}
                      </small>
                    )}
                    {findings.length > 0 && covered.length < 5 && (
                      <small>
                        {de ? "Anknüpfend an" : "Following up on"} “
                        {findings.at(-1)?.quote}”
                      </small>
                    )}
                    {prompts[subject][de ? 2 : 1]}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="agent-question" aria-live="polite">
                  {current?.question || opening}
                </div>
                {current && (
                  <p>
                    {current.channel} · {current.transcript}
                  </p>
                )}
                {pending.map((f) => (
                  <div key={f.field} className="agent-proposal">
                    <strong>
                      {f.changed ? "Correction · " : ""}
                      {values[f.field]} → {f.value} {label(f.field)}
                    </strong>
                    <small>“{f.quote}”</small>
                    <div className="actions">
                      <button
                        type="button"
                        className="primary"
                        onClick={() => resolve(f, true)}
                      >
                        {f.changed ? "Replace value" : "Accept value"}
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => resolve(f, false)}
                      >
                        Skip
                      </button>
                    </div>
                  </div>
                ))}
              </>
            )}
            {!pending.length && !candidates.length && (
              <>
                <label>
                  {discovery
                    ? "Answer · describe the work without names or personal data"
                    : "Answer · one or more figures with units"}
                  <textarea
                    value={text}
                    disabled={locked || busy}
                    maxLength={1600}
                    placeholder={
                      discovery
                        ? de
                          ? "Wir bündeln Feedback. Freigaben verzögern sich oft."
                          : "We group feedback. Approvals often cause delays."
                        : de
                          ? "Wir haben 8,5 FTE mit 120 Stunden pro FTE und Monat."
                          : "We have 8.5 FTE and 120 hours per FTE per month."
                    }
                    onChange={(e) => type(e.target.value)}
                  />
                </label>
                <button
                  className="primary"
                  disabled={!text.trim() || locked || busy}
                  onClick={() => void send()}
                >
                  Send answer
                </button>
                {!text && (
                  <VoiceAnswer
                    questions={fields}
                    token={token}
                    onUse={() => {}}
                    lock={lock}
                    conversation={{ lang, send, discovery }}
                  />
                )}
              </>
            )}
            {busy && <p role="status">Checking answer…</p>}
            {error && <p role="alert">{error}</p>}
            <p>
              Only enter aggregate data. Your answer, the question key and
              {discovery ? "covered topic labels" : "accepted numbers"} go to
              n8n and the Eraneos gateway. Keep names out of your answers.
              Leaving this view clears the conversation.
            </p>
          </div>
        )}
        <div>
          {(discovery || findings.length > 0) && (
            <DiscoveryReview
              items={findings}
              remove={
                review || lockedForm
                  ? undefined
                  : (i) => save(findings.filter((_, index) => index !== i))
              }
            />
          )}
          {(!discovery || review) && (
            <>
              {" "}
              <h3>
                {review ? "Review planning figures" : "Workforce profile"} ·{" "}
                {keys.length - remaining.length}/{keys.length}
              </h3>
              <div className="wp-compare">
                <table>
                  <thead>
                    <tr>
                      <th>Measure</th>
                      <th>Plan</th>
                      <th>Draft</th>
                      <th>Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fields.map(([k, , u]) => (
                      <tr key={k}>
                        <th>
                          {k} · {u}
                        </th>
                        <td>{base[k]}</td>
                        <td>{values[k]}</td>
                        <td
                          data-fit={
                            unresolved.includes(k)
                              ? "near"
                              : known[k] === undefined
                                ? "unknown"
                                : "met"
                          }
                        >
                          {unresolved.includes(k)
                            ? "Clarify"
                            : (sources[k] ?? "Baseline")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>
                Team capacity ·{" "}
                <strong>{num(values.fte * values.hours)} h/month</strong> ·
                Selected task ·{" "}
                <strong>
                  {num((values.volume * values.minutes) / 60)} h/month
                </strong>
              </p>
              {(values.volume * values.minutes) / 60 >
                values.fte * values.hours && (
                <p className="callout">
                  One task exceeds total team capacity. Check the reporting
                  period, staffing and workload.
                </p>
              )}
            </>
          )}
          <label>
            Evidence and sources
            <textarea
              maxLength={1200}
              disabled={confirmed}
              value={evidence}
              onChange={(e) => note(e.target.value)}
            />
          </label>
          <label>
            Open questions
            <textarea
              maxLength={1200}
              disabled={confirmed}
              value={open}
              onChange={(e) => question(e.target.value)}
            />
          </label>
          {remaining.length > 0 && (!discovery || review) && (
            <p>
              Baseline or prior values remain for {remaining.join(", ")}. These
              are marked for follow-up in the profile.
            </p>
          )}
          {discovery && !!unresolved.length && (
            <p role="alert">
              Resolve unclear values in Planning figures before review.
            </p>
          )}
          {stale && !confirmed && (
            <p role="alert">
              Planning inputs changed. End this interview and start again.
            </p>
          )}
          <div className="actions">
            {!confirmed &&
              (review ? (
                <>
                  <button className="secondary" onClick={() => check(false)}>
                    Resume interview
                  </button>
                  <button
                    className="primary"
                    disabled={stale || !!unresolved.length}
                    onClick={() => {
                      if (Object.keys(known).length) apply(values);
                      confirm(true);
                    }}
                  >
                    {Object.keys(known).length
                      ? "Confirm and apply"
                      : "Confirm profile"}
                  </button>
                </>
              ) : (
                <button
                  className="primary"
                  disabled={
                    lockedForm ||
                    (!Object.keys(known).length && !findings.length) ||
                    !!unresolved.length
                  }
                  onClick={() => check(true)}
                >
                  Review profile
                </button>
              ))}
            <button className="secondary" disabled={lockedForm} onClick={file}>
              Download workforce profile
            </button>
            {confirmed && (
              <Collect
                profile={snapshot}
                values={values}
                label="Confirmed baseline"
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
