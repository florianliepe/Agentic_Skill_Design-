"use client";
import { useEffect, useRef, useState } from "react";
import { Collect } from "./transformation";
import { personalApiUrl } from "@/lib/sbo-client";
import { report } from "@/lib/reliability";
import { reportFile } from "@/lib/workforce.mjs";
import { impact, type Inputs, type Option } from "@/lib/discovery-impact";
import type { Profile } from "./workforce-conversation";
import type { Finding } from "./discovery";
export type Adopt = (
  v: Inputs,
  edit: Pick<Option, "potential" | "review" | "level">,
) => void;
const names = ["Baseline", "Targeted AI", "Process redesign"];
const n = (x: number) => Number(x.toFixed(2));
type Props = {
  profile: Profile;
  values: Inputs;
  sources: Partial<Record<keyof Inputs, string>>;
  findings: Finding[];
  token: string;
  download: (name: string, body: string) => void;
  adopt: Adopt;
  stale: boolean;
};
const fields: [keyof Inputs, string, number, number][] = [
  ["fte", "Team FTE", 0, 10000],
  ["hours", "Hours / FTE", 40, 200],
  ["growth", "Growth %", -50, 150],
  ["adoption", "Adoption %", 0, 100],
  ["volume", "Units / month", 0, 100000],
  ["minutes", "Min / unit", 1, 1440],
];
export default function DiscoveryScenarios({
  profile,
  values,
  sources,
  findings,
  token,
  download,
  adopt,
  stale,
}: Props) {
  const [options, set] = useState<Option[]>([]),
    [v, update] = useState(values),
    [status, message] = useState(""),
    [busy, wait] = useState(false),
    [review, choose] = useState(0),
    [applied, finish] = useState(0);
  const [initial, save] = useState<Option[]>([]);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const { items, selected, role, site, horizon } = profile,
    t = items[selected];
  const locked = profile.items[selected].locked??selected === 4;
  const refs = (o: Option) => o.refs.map((id) => findings[id - 1]);
  const permitted = (o: Option) =>
    !locked && refs(o).some((f) => f.topic === "automation");
  async function generate() {
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 46000);
    wait(true);
    message("");
    try {
      const url = new URL(personalApiUrl);
      if (
        url.origin !== "https://eraneos-agentic-platform.azurewebsites.net" ||
        url.pathname !== "/webhook/agentic-skill-design-auth-v1"
      )
        throw Error();
      const res = await fetch(
        new URL("agentic-skill-design-scenario-v1", url),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          redirect: "error",
          cache: "no-store",
          signal: controller.signal,
          body: JSON.stringify({
            token,
            confirmed: true,
            task: t.name,
            skill: t.skill,
            level: t.level,
            minutes: values.minutes,
            findings: findings.map(({ topic, quote }) => ({ topic, quote })),
          }),
        },
      );
      if (res.status === 401) {
        report("Expired", 401);
        return;
      }
      if (!res.ok) throw Error();
      const data = await res.json();
      if (!data.ok || !Array.isArray(data.options) || data.options.length !== 2)
        throw Error();
      const proposals = data.options.map((o: Option) =>
        permitted(o) ? o : { ...o, potential: 0, review: 0 },
      );
      save(proposals);
      set(proposals);
    } catch {
      message(
        "Unable to validate the scenarios. Your profile remains available. Please retry.",
      );
    } finally {
      clearTimeout(timer);
      wait(false);
    }
  }
  const base: Option = {
    change: t.name,
    human: t.control,
    future: t.skill,
    level: t.level,
    potential: 0,
    review: 0,
    why: "Current method at projected demand",
    refs: [],
  };
  const list = [base, ...options].map((o, i) => ({
    ...o,
    ...impact(items, selected, v, o),
    name: names[i],
  }));
  const max = Math.max(1, ...list.map((x) => x.task));
  const source = (k: keyof Inputs) =>
    v[k] !== values[k] ? "Edited" : (sources[k] ?? "Plan assumption");
  function exportFile(html: boolean) {
    const rows: (string | number)[][] = [
      ["Role / site", role + " · " + site],
      ["Activity", t.name],
      ["Horizon", horizon + " months"],
      [
        "Context",
        "Synthetic planning model. Only the selected activity changes. Monthly workload excludes skill eligibility.",
      ],
      [
        "Decision",
        applied ? names[applied] + " applied locally" : "Draft hypotheses",
      ],
      ...fields.map(([k, label]) => [label, v[k] + " · " + source(k)]),
    ];
    for (const [i, x] of list.entries()) {
      if (i)
        rows.push(
          [
            x.name,
            "Original AI assumptions",
            "Reduction " +
              initial[i - 1].potential +
              "%, review " +
              initial[i - 1].review +
              " min, minimum L" +
              initial[i - 1].level,
          ],
          [
            x.name,
            "Source",
            JSON.stringify(options[i - 1]) === JSON.stringify(initial[i - 1])
              ? "AI hypothesis"
              : "Edited hypothesis",
          ],
        );
      rows.push(
        [x.name, "Task", x.change],
        [x.name, "Human check", x.human],
        [x.name, "AI time reduction %", x.potential],
        [x.name, "AI units", n(x.assisted)],
        [x.name, "Review min / AI unit", x.review],
        [x.name, "Gross saved hours", n(x.gross)],
        [x.name, "Added review hours", n(x.reviewHours)],
        [x.name, "Activity hours", n(x.task)],
        [x.name, "Team FTE needed", n(x.total)],
        [x.name, "FTE change", n(x.delta)],
        [x.name, "Capacity shortfall FTE", n(x.shortfall)],
        [x.name, t.skill + " minimum", x.level],
        [x.name, "Capability", x.future],
        [x.name, "Original rationale", x.why],
        ...refs(x).map((f) => [x.name, f.topic + " · " + f.source, f.quote]),
      );
    }
    const headers = ["Scenario or context", "Measure", "Value"];
    const raw = reportFile(
      headers,
      rows.map((r) => (r.length === 2 ? ["Context", ...r] : r)),
      html,
      "Discovery scenarios · " + role,
    );
    const content = html
      ? raw.replace(
          /<p>Weighted share[^<]*<\/p>/,
          "<p>Planning hypotheses. Required FTE = monthly effort after savings and human review / productive hours per FTE.</p>" +
            list
              .map(
                (x) =>
                  "<section style='display:inline-block;width:29%;padding:1%;margin:0.5%;background:#faf4ef'><b>" +
                  x.name +
                  "</b><h2>" +
                  n(x.total) +
                  " FTE</h2><div style='height:10px;background:#ddd'><div style='height:10px;background:#473e37;width:" +
                  (100 * x.task) / max +
                  "%'></div></div><p>" +
                  n(x.task) +
                  " activity hours · " +
                  n(x.reviewHours) +
                  " h review</p><p>Minimum L" +
                  x.level +
                  " · " +
                  n(x.shortfall) +
                  " FTE shortfall</p></section>",
              )
              .join("") +
            "<br><br>",
        )
      : raw;
    download("discovery-scenarios." + (html ? "html" : "csv"), content);
  }
  const disabled = !!applied || stale;
  return (
    <section className="ds-panel">
      <div className="wi-head">
        <h2>Discovery to scenario</h2>
        {!!options.length && (
          <div className="actions">
            <button className="secondary" onClick={() => exportFile(true)}>
              Scenario HTML
            </button>
            <button className="secondary" onClick={() => exportFile(false)}>
              Scenario CSV
            </button>
          </div>
        )}
      </div>
      {!options.length ? (
        <>
          <p>
            Compare two AI proposals with the current process. Sends reviewed
            excerpts, task, minutes and skill requirement to n8n and the Eraneos
            gateway. No audio or source notes.
          </p>
          <button
            className="primary"
            disabled={busy || disabled || findings.length > 30}
            onClick={generate}
          >
            {busy ? "Building scenarios…" : "Generate scenarios"}
          </button>
          {findings.length > 30 && <p>Maximum 30 findings per comparison.</p>}
          {status && <p role="alert">{status}</p>}
        </>
      ) : (
        <>
          <p>
            {t.name} · month {horizon} · same demand across scenarios. Only this
            activity changes. FTE measures workload before skill checks.
          </p>
          <div className="ds-inputs">
            {fields.map(([k, label, min, max]) => (
              <label key={k}>
                {label}
                <input
                  disabled={disabled}
                  type="number"
                  min={min}
                  max={max}
                  step={k === "fte" ? 0.01 : 1}
                  defaultValue={v[k]}
                  onBlur={(e) => {
                    e.target.value = String(v[k]);
                  }}
                  onChange={(e) => {
                    choose(0);
                    const x = +e.target.value;
                    update({
                      ...v,
                      [k]: Math.min(
                        max,
                        Math.max(min, k === "fte" ? n(x) : Math.round(x)),
                      ),
                    });
                  }}
                />
                <small>{source(k)}</small>
              </label>
            ))}
          </div>
          <div className="ds-grid">
            {list.map((x, i) => (
              <article
                key={x.name}
                data-selected={(review || applied) === i && i > 0}
              >
                <h3>{x.name}</h3>
                <b className="ds-number">{n(x.total)} FTE</b>
                <p>
                  {i
                    ? (x.delta > 0 ? "+" : "") + n(x.delta) + " vs baseline"
                    : "Team workload"}{" "}
                  · {n(x.shortfall)} FTE shortfall
                </p>
                <div className="ds-bar">
                  <span
                    style={{
                      width: ((x.task - x.reviewHours) * 100) / max + "%",
                    }}
                  />
                  <span style={{ width: (x.reviewHours * 100) / max + "%" }} />
                </div>
                <strong>{n(x.task)} h / month</strong> · {n(x.reviewHours)} h
                review
                <p>
                  {n(x.assisted)} assisted units · {n(x.gross)} h gross savings
                </p>
                <p>{x.change}</p>
                <p>
                  <strong>Human check</strong> · {x.human}
                </p>
                <strong>
                  {t.skill} · L{t.level}
                  {i ? " → L" + x.level : ""}
                </strong>
                <div className="ds-level">
                  {[1, 2, 3, 4].map((l) => (
                    <span key={l} data-lit={l <= x.level} />
                  ))}
                </div>
                {i > 0 && (
                  <>
                    <p>
                      <strong>Future skill</strong> · {x.future}
                    </p>
                    <small>
                      {JSON.stringify(options[i - 1]) ===
                      JSON.stringify(initial[i - 1])
                        ? "AI assumptions"
                        : "Edited assumptions"}
                    </small>
                    {(["potential", "review", "level"] as const).map((k, j) => (
                      <label key={k}>
                        {
                          [
                            "Gross reduction %",
                            "Review min / assisted unit",
                            "Primary skill minimum",
                          ][j]
                        }
                        <input
                          aria-label={x.name + " " + k}
                          disabled={
                            disabled ||
                            (j !== 2 && !permitted(x)) ||
                            (j === 1 && !x.potential)
                          }
                          type="number"
                          min={j ? 1 : 0}
                          max={[100, 1440, 4][j]}
                          key={k === "review" ? String(!!x.potential) : k}
                          defaultValue={x[k]}
                          onBlur={(e) => {
                            e.target.value = String(x[k]);
                          }}
                          onChange={(e) => {
                            choose(0);
                            const val = Math.min(
                              [100, 1440, 4][j],
                              Math.max(j ? 1 : 0, Math.round(+e.target.value)),
                            );
                            set(
                              options.map((a, b) =>
                                b !== i - 1
                                  ? a
                                  : {
                                      ...a,
                                      [k]: val,
                                      ...(k === "potential"
                                        ? {
                                            review: val
                                              ? Math.max(1, a.review)
                                              : 0,
                                          }
                                        : {}),
                                    },
                              ),
                            );
                          }}
                        />
                      </label>
                    ))}
                    {!permitted(x) && (
                      <small>
                        Automation locked · protected approval or no cited
                        automation evidence.
                      </small>
                    )}
                    <details>
                      <summary>Evidence & rationale ({x.refs.length})</summary>
                      <p>{x.why}</p>
                      {refs(x).map((f, j) => (
                        <p key={j}>
                          {f.topic} · “{f.quote}”
                        </p>
                      ))}
                    </details>
                    <button
                      disabled={disabled}
                      className="secondary"
                      onClick={() => choose(i)}
                    >
                      Review {x.name}
                    </button>
                  </>
                )}
              </article>
            ))}
          </div>
          <p>
            Bars show activity hours. Orange marks added review time. Gross
            saving = assisted units × minutes × reduction ÷ 60. Assumptions are
            illustrative. Verify every cited statement and the suitability of
            automation.
          </p>
          {review > 0 && !disabled && (
            <div className="agent-proposal">
              <h3>Review · {names[review]}</h3>
              <p>{list[review].why}</p>
              {refs(list[review]).map((f, j) => (
                <p key={j}>“{f.quote}”</p>
              ))}
              <p>
                Update local task reduction {t.potential} →{" "}
                {list[review].potential}%, review {t.review} →{" "}
                {list[review].review} min and minimum L{t.level} → L
                {list[review].level}.{" "}
                {fields
                  .filter(([k]) => v[k] !== values[k])
                  .map(
                    ([k, label]) =>
                      label + " " + values[k] + " → " + v[k] + ". ",
                  )}
                Hours, growth and adoption are shared planning settings. The
                main planner also models other tasks. Task descriptions and new
                capabilities stay in the report.
              </p>
              <button
                className="primary"
                onClick={() => {
                  const { potential, review: minutes, level } = list[review];
                  adopt(v, { potential, review: minutes, level });
                  finish(review);
                  choose(0);
                }}
              >
                Confirm local scenario
              </button>
            </div>
          )}
          {applied > 0 && (
            <p role="status">
              {names[applied]} applied locally. Export before closing.{" "}
              <Collect
                profile={profile}
                values={v}
                option={list[applied]}
                label={names[applied]}
              />
            </p>
          )}
        </>
      )}
      {stale && !applied && (
        <p role="alert">
          Plan changed since confirmation. Start a fresh interview to apply
          changes.
        </p>
      )}
    </section>
  );
}
