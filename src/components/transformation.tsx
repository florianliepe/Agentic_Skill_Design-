"use client";
import Roadmap from "./roadmap";
import { createContext, useContext, useState } from "react";
import {
  empty,
  portfolio,
  sample,
  slot,
  team,
  validate,
  type Entry,
  type Portfolio,
} from "@/lib/transformation";
import { names, priorities, levers } from "@/lib/workforce-options";
import { tasksFor, type WorkGroup } from "@/lib/workforce-tasks";
import { reportFile } from "@/lib/workforce.mjs";
import type { Inputs, Option } from "@/lib/discovery-impact";
import type { Profile } from "./workforce-conversation";
export const PortfolioContext = createContext<
  ((entry: Entry, horizon: number) => void) | null
>(null);
export function Collect({
  profile,
  values,
  option,
  label,
}: {
  profile: Profile;
  values: Inputs;
  option?: Option;
  label: string;
}) {
  const add = useContext(PortfolioContext);
  if (!add) return null;
  const t = profile.items[profile.selected];
  return (
    <button
      className="secondary"
      onClick={() =>
        add(
          {
            ...values,
            id: crypto.randomUUID(),
            title: label,
            role: profile.role,
            site: profile.site,
            task: profile.selected,
            level: option?.level ?? t.level,
            potential: option?.potential ?? 0,
            review: option?.review ?? 0,
            source: "Confirmed · " + new Date().toISOString(),
            change: option?.change ?? t.name,
            future: option?.future ?? t.skill,
            control: option?.human ?? t.control,
            active: true,
            after: [],
            delay: 1,
            blocked: false,
          },
          profile.horizon,
        )
      }
    >
      Add {option ? "scenario" : "interview"} to portfolio
    </button>
  );
}
const fmt = (x: number) => Number(x.toFixed(2));
const euro = (x: number) => Math.round(x).toLocaleString("en-GB") + " €";
type Props = {
  p: Portfolio;
  set: (p: Portfolio) => void;
  groups: WorkGroup[];
  download: (name: string, body: string) => void;
  go: (tab: string) => void;
};
export default function Transformation({
  p,
  set,
  groups,
  download,
  go,
}: Props) {
  const [roadmap, open] = useState(false);
  const [error, warn] = useState(""),
    [focus, select] = useState("");
  const entries = p.entries;
  function replace(next: Portfolio) {
    try {
      validate(next, groups);
      set(next);
      warn("");
    } catch (e) {
      warn(e instanceof Error ? e.message : "Invalid portfolio");
    }
  }
  const selected = entries.find((x) => x.id === focus) ?? entries[0];
  function patch(change: Partial<Entry>) {
    replace({
      ...p,
      entries: entries.map((x) =>
        x.id === selected.id
          ? { ...x, ...change }
          : change.active && slot(x) === slot(selected)
            ? { ...x, active: false }
            : x,
      ),
    });
  }
  const task = (x: Entry) =>
    tasksFor(groups.find((g) => g.role === x.role && g.location === x.site)!)[
      x.task
    ];
  const label = (x: Entry) =>
    "T" + (entries.indexOf(x) + 1) + " · " + task(x).name;
  const conflicts = entries.filter(
    (a) =>
      a.active &&
      entries.some(
        (b) =>
          b.active &&
          team(a) === team(b) &&
          (a.fte !== b.fte || a.hours !== b.hours || a.growth !== b.growth),
      ),
  );
  const { teams, ready } = conflicts.length
    ? { teams: [], ready: new Map<string, number>() }
    : portfolio(p, groups);
  const total = (key: "chosen" | "best" | "reference") =>
    teams.reduce(
      (s, t) => {
        const r = t[key];
        return {
          cost: s.cost + r.cost,
          gap: s.gap + r.end.gap,
          due: s.due + r.due,
          need: s.need + r.end.need,
          bridge: s.bridge + r.bridge,
        };
      },
      { cost: 0, gap: 0, due: 0, need: 0, bridge: 0 },
    );
  const base = total("reference"),
    plan = total("chosen"),
    best = total("best");
  const mix = names.map((a) => ({
    a,
    count: teams.filter((t) => t.chosen.mix.includes(a)).length,
    amount: teams.reduce((s, t) => s + t.chosen.end.effect[a] / t.hours, 0),
  }));
  const peak = Math.max(
    1,
    base.gap,
    ...Array.from({ length: p.horizon }, (_, i) =>
      teams.reduce((s, t) => s + t.chosen.months[i].gap, 0),
    ),
  );
  const max = Math.max(1, ...mix.map((x) => x.amount));
  function exportPlan(html: boolean) {
    const rows: (string | number)[][] = [
      ["Portfolio", "Horizon months", p.horizon],
      ["Portfolio", "Deadline month", p.deadline],
      ["Portfolio", "Priority", priorities[p.priority]],
    ];
    for (const [name, r] of [
      ["Baseline", base],
      ["Recommended", best],
      ["Selected", plan],
    ] as const)
      rows.push(
        [name, "Total EUR", fmt(r.cost)],
        [name, "Bridge EUR", fmt(r.bridge)],
        [name, "Due gap FTE", fmt(r.due)],
        [name, "End gap FTE", fmt(r.gap)],
        [name, "Required FTE", fmt(r.need)],
      );
    for (const x of mix)
      rows.push([x.a, "End contribution FTE", fmt(x.amount)]);
    for (const t of teams)
      rows.push(
        [t.key, "Recommended", t.best.mix.join(", ") || "None"],
        [t.key, "Selected", t.chosen.mix.join(", ") || "None"],
        [t.key, "Fit %", t.chosen.fit],
        [t.key, "Total EUR", fmt(t.chosen.cost)],
        [t.key, "End gap FTE", fmt(t.chosen.end.gap)],
        [t.key, "Setup EUR", t.chosen.setup],
        [t.key, "Bridge EUR", fmt(t.chosen.bridge)],
        [t.key, "Residual cover EUR", fmt(t.chosen.ongoing)],
      );
    for (const e of entries) {
      const k = team(e) + " · " + label(e);
      rows.push(
        [k, e.active ? "Active" : "Alternative", e.title],
        [k, "Source", e.source],
        [
          k,
          "Prerequisites",
          e.after
            .map((id) => label(entries.find((x) => x.id === id)!))
            .join(", "),
        ],
        [
          k,
          "Ready after months",
          Number.isFinite(ready.get(e.id))
            ? ready.get(e.id)!
            : "Blocked or inactive",
        ],
        [k, "Change", e.change],
        [k, "Control", e.control],
        [k, "Skill", e.future],
        [k, "Target", e.level],
        [k, "Volume", e.volume],
        [k, "Minutes", e.minutes],
        [k, "Reduction %", e.potential],
        [k, "Review min", e.review],
        [k, "Adoption %", e.adoption],
        [k, "FTE", e.fte],
        [k, "Hours per FTE", e.hours],
        [k, "Growth %", e.growth],
      );
    }
    const file = reportFile(
      ["Scope", "Measure", "Value"],
      rows,
      html,
      "Workforce Transformation Portfolio",
    );
    download(
      "transformation-portfolio." + (html ? "html" : "csv"),
      html
        ? file.replace(
            /<p>Weighted share[^<]*<\/p>/,
            "<p>Illustrative monthly workload and coverage. Total cost includes temporary cover. Remaining gap excludes temporary cover.</p>" +
              mix
                .map(
                  (x) =>
                    "<p>" +
                    x.a +
                    " · " +
                    fmt(x.amount) +
                    " FTE</p><div style='height:9px;background:#ff6428;width:" +
                    (100 * x.amount) / max +
                    "%'></div>",
                )
                .join(""),
          )
        : file,
    );
  }
  return (
    <section className="wi-box tp">
      <div className="wi-head">
        <h2>Transformation portfolio</h2>
        <div className="actions">
          <button
            className="secondary"
            onClick={() => {
              if (
                !entries.length ||
                confirm(
                  "Replace this portfolio with five synthetic interviews?",
                )
              )
                replace(sample(groups));
            }}
          >
            Load sample
          </button>
          <button className="secondary" onClick={() => go("Scenario planning")}>
            New interview
          </button>
          <button
            className="text-button"
            onClick={() => {
              if (confirm("Clear this local portfolio?")) replace(empty());
            }}
          >
            Clear portfolio
          </button>
        </div>
      </div>
      <p>
        Local session · {entries.length} interviews · {teams.length} teams. Save
        JSON before leaving Workforce intelligence. No automatic storage.
      </p>
      <div className="tp-tools">
        <label>
          Horizon
          <select
            value={p.horizon}
            onChange={(e) =>
              replace({
                ...p,
                limits: undefined,
                horizon: +e.target.value,
                deadline: Math.min(p.deadline, +e.target.value),
              })
            }
          >
            {[12, 24, 60].map((h) => (
              <option key={h} value={h}>
                {h} months
              </option>
            ))}
          </select>
        </label>
        <label>
          Cover by
          <select
            value={p.deadline}
            onChange={(e) => replace({ ...p, deadline: +e.target.value })}
          >
            {Array.from({ length: p.horizon }, (_, i) => (
              <option key={i} value={i + 1}>
                Month {i + 1}
              </option>
            ))}
          </select>
        </label>
        <label>
          Strategic priority
          <select
            value={p.priority}
            onChange={(e) => replace({ ...p, priority: +e.target.value })}
          >
            {priorities.map((a, i) => (
              <option key={a} value={i}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label>
          Import JSON
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                if (f.size > 1500000) throw Error();
                const next = validate(JSON.parse(await f.text()), groups);
                if (
                  !entries.length ||
                  confirm("Replace the current portfolio with this file?")
                )
                  replace(next);
              } catch {
                warn(
                  "Invalid JSON, duplicate active task or circular dependency. Current portfolio preserved.",
                );
              }
            }}
          />
        </label>
        <div className="actions">
          <button
            className="secondary"
            onClick={() =>
              download("portfolio.json", JSON.stringify(p, null, 2))
            }
          >
            Save JSON
          </button>
          {!!teams.length && !roadmap && (
            <>
              <button className="secondary" onClick={() => exportPlan(true)}>
                Portfolio HTML
              </button>
              <button className="secondary" onClick={() => exportPlan(false)}>
                Portfolio CSV
              </button>
            </>
          )}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {!entries.length && (
        <p className="callout">
          Load the sample or open Guided intake → Interview agent. Confirm an
          interview or a scenario, then add it here.
        </p>
      )}
      {!!conflicts.length && (
        <p role="alert">
          Conflicting team FTE, hours or growth. Select the preferred task below
          and align the team before calculating.
        </p>
      )}
      {!!teams.length && (
        <div className="actions rm-tabs">
          <button
            className={!roadmap ? "primary" : "secondary"}
            aria-pressed={!roadmap}
            onClick={() => open(false)}
          >
            Portfolio mix
          </button>
          <button
            className={roadmap ? "primary" : "secondary"}
            aria-pressed={roadmap}
            onClick={() => open(true)}
          >
            Roadmap & investment
          </button>
        </div>
      )}
      {!!teams.length && roadmap && (
        <Roadmap
          p={p}
          teams={teams}
          change={(limits) => replace({ ...p, limits })}
          download={download}
        />
      )}
      {!!teams.length && !roadmap && (
        <>
          <div className="tp-kpis">
            {[
              [
                "Required FTE",
                fmt(plan.need),
                fmt(base.need) + " before measures",
              ],
              [
                "Gap · M" + p.deadline,
                fmt(plan.due),
                fmt(base.due) + " before measures",
              ],
              [
                "Gap · M" + p.horizon,
                fmt(plan.gap),
                fmt(best.gap) + " recommended",
              ],
              ["Total cost", euro(plan.cost), euro(base.cost) + " baseline"],
              [
                "Bridge cost",
                euro(plan.bridge),
                euro(base.bridge) + " baseline bridge",
              ],
            ].map(([l, v, h]) => (
              <div key={l}>
                <small>{l}</small>
                <strong>{v}</strong>
                <small>{h}</small>
              </div>
            ))}
          </div>
          <div className="tp-columns">
            <section>
              <h3>Contribution at month {p.horizon}</h3>
              {mix.map((x) => (
                <div key={x.a} className="tp-bar">
                  <span>
                    {x.a} · {x.count}
                  </span>
                  <div>
                    <i style={{ width: (100 * x.amount) / max + "%" }} />
                  </div>
                  <b>{fmt(x.amount)} FTE</b>
                </div>
              ))}
              <small>
                Teams using each action · capacity used, protected or saved
              </small>
            </section>
            <section>
              <h3>Uncovered FTE by month</h3>
              <div className="tp-timeline">
                {Array.from({ length: p.horizon }, (_, i) => {
                  const gap = (k: "chosen" | "reference") =>
                    teams.reduce((s, t) => s + t[k].months[i].gap, 0);
                  const value = gap("chosen"),
                    limit = peak;
                  return (
                    <div
                      key={i}
                      data-due={i + 1 === p.deadline}
                      title={"Month " + (i + 1) + " · " + fmt(value) + " FTE"}
                    >
                      <i
                        style={{
                          height: (100 * gap("reference")) / limit + "%",
                        }}
                      />
                      <b style={{ height: (100 * value) / limit + "%" }} />
                    </div>
                  );
                })}
              </div>
              <small>
                M1 → M{p.horizon} · grey baseline, orange selected · deadline M
                {p.deadline}
              </small>
            </section>
          </div>
          <div className="wi-head">
            <h3>Team decisions</h3>
            <button
              className="text-button"
              onClick={() => replace({ ...p, manual: {} })}
            >
              Restore recommendations
            </button>
          </div>
          <p>
            Recommended total {euro(best.cost)} · selected {euro(plan.cost)} ·{" "}
            {fmt(plan.gap)} FTE left at horizon. Overrides remain active until
            reset.
          </p>
          <div className="wp-compare">
            <table>
              <thead>
                <tr>
                  {[
                    "Role · location",
                    ...names,
                    "Fit",
                    "Due gap",
                    "End gap",
                    "Total cost",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {teams.map(({ key, chosen, best }) => (
                  <tr key={key}>
                    <th>
                      {key}
                      <small>
                        {p.manual[key] ? "Manual · suggested" : "Recommended"} ·{" "}
                        {best.mix.join(" + ") || "No action"}
                      </small>
                    </th>
                    {names.map((a) => (
                      <td key={a}>
                        <input
                          type="checkbox"
                          aria-label={key + " " + a}
                          checked={chosen.mix.includes(a)}
                          onChange={() =>
                            replace({
                              ...p,
                              manual: {
                                ...p.manual,
                                [key]: chosen.mix.includes(a)
                                  ? chosen.mix.filter((x) => x !== a)
                                  : [...chosen.mix, a],
                              },
                            })
                          }
                        />
                      </td>
                    ))}
                    <td>{chosen.fit}%</td>
                    <td>{fmt(chosen.due)}</td>
                    <td>{fmt(chosen.end.gap)}</td>
                    <td>{euro(chosen.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details>
            <summary>How the mix is calculated</summary>
            <p>
              All 32 combinations per team are ranked by lowest gap at the
              deadline, then at the horizon, then highest contribution-weighted
              fit and lowest total cost. The selected priority weighs 60%, the
              others 20% each. Manual choices override recommendations until
              reset.
            </p>
            <p>
              Each role and site includes the five baseline tasks once.
              Interviews replace matching tasks. Growth applies throughout.
              Local work needs sufficient skills. Other sites outside this
              portfolio share 5% spare time equally across teams in the same
              role, subject to skills and transferability.
            </p>
            <p>
              Build adds up to 0.75 qualified FTE, Buy up to 1. Retain protects
              75% of 8% at risk. Bot credits positive net savings after review
              and prerequisites. Borrow costs €55/h. Bot costs €3,000/month.
              Temporary cover costs €85/h before and after the deadline and does
              not close structural gaps.
            </p>
            {names.map((a) => (
              <p key={a}>
                {a} · {levers[a].lead} months lead · {euro(levers[a].setup)}{" "}
                setup · {euro(levers[a].monthly)} fixed monthly
              </p>
            ))}
          </details>
        </>
      )}
      {selected && (
        <>
          <h3>Task dependencies</h3>
          {!conflicts.length && (
            <div className="tp-path">
              {entries
                .filter((e) => e.active)
                .map((e) => {
                  const start = ready.get(e.id)!;
                  const id = "T" + (entries.indexOf(e) + 1);
                  return (
                    <button
                      key={id}
                      onClick={() => select(e.id)}
                      title={label(e)}
                      aria-pressed={e.id === selected.id}
                    >
                      <strong>{id}</strong>
                      <div>
                        <i
                          style={{
                            width:
                              Math.min(100, (start / p.horizon) * 100) + "%",
                          }}
                        />
                      </div>
                      <span>
                        {!Number.isFinite(start)
                          ? "Blocked"
                          : start >= p.horizon
                            ? "Beyond horizon"
                            : "M" + (start + 1)}
                      </span>
                    </button>
                  );
                })}
            </div>
          )}
          <p>
            Readiness follows the last prerequisite plus preparation time.
            Blocking a task delays downstream automation. Alternate interviews
            stay out of the totals.
          </p>
          <div className="tp-columns">
            <div className="tp-list">
              {entries.map((e) => (
                <button
                  key={e.id}
                  aria-pressed={e.id === selected.id}
                  onClick={() => select(e.id)}
                >
                  <strong>{label(e)}</strong>
                  {e.after.length > 0 && (
                    <small>
                      After{" "}
                      {e.after
                        .map(
                          (id) =>
                            "T" + (entries.findIndex((x) => x.id === id) + 1),
                        )
                        .join(" + ")}
                    </small>
                  )}
                  <small>
                    {team(e)} · {e.title}
                  </small>
                  <span>
                    {!e.active
                      ? "Alternative"
                      : !Number.isFinite(ready.get(e.id))
                        ? "Blocked"
                        : "Ready after " + ready.get(e.id) + " mo"}
                  </span>
                </button>
              ))}
            </div>
            <div className="tp-edit">
              <strong>{label(selected)}</strong>
              <p>
                {selected.change} · {selected.future} · L{selected.level}
              </p>
              <small>
                {selected.control} · {selected.source}
              </small>
              <p>
                {selected.fte} FTE · {selected.hours} h/FTE · {selected.growth}%
                growth · {selected.volume} units × {selected.minutes} min ·{" "}
                {selected.potential}% reduction · {selected.review} min review
              </p>
              {conflicts.includes(selected) && (
                <button
                  className="secondary"
                  onClick={() =>
                    replace({
                      ...p,
                      entries: entries.map((e) =>
                        team(e) === team(selected)
                          ? {
                              ...e,
                              fte: selected.fte,
                              hours: selected.hours,
                              growth: selected.growth,
                            }
                          : e,
                      ),
                    })
                  }
                >
                  Use these team assumptions
                </button>
              )}
              <label>
                Preparation months
                <select
                  value={selected.delay}
                  onChange={(e) => patch({ delay: +e.target.value })}
                >
                  {Array.from({ length: 61 }, (_, i) => (
                    <option key={i}>{i}</option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={selected.blocked}
                  onChange={() => patch({ blocked: !selected.blocked })}
                />{" "}
                Block rollout
              </label>
              <details open>
                <summary>Prerequisites</summary>
                {entries
                  .filter((e) => e.id !== selected.id)
                  .map((e) => (
                    <label key={e.id}>
                      <input
                        type="checkbox"
                        checked={selected.after.includes(e.id)}
                        onChange={() =>
                          patch({
                            after: selected.after.includes(e.id)
                              ? selected.after.filter((x) => x !== e.id)
                              : [...selected.after, e.id],
                          })
                        }
                      />
                      {label(e)} · {team(e)}
                    </label>
                  ))}
              </details>
              <div className="actions">
                <button
                  className="secondary"
                  onClick={() => patch({ active: !selected.active })}
                >
                  {selected.active ? "Exclude task" : "Use this version"}
                </button>
                <button
                  className="text-button"
                  onClick={() => {
                    if (entries.some((e) => e.after.includes(selected.id)))
                      return warn("Remove dependent links first.");
                    const manual = { ...p.manual };
                    const rest = entries.filter((e) => e.id !== selected.id);
                    if (!rest.some((x) => team(x) === team(selected)))
                      delete manual[team(selected)];
                    replace({ ...p, manual, entries: rest });
                  }}
                >
                  Remove task
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
