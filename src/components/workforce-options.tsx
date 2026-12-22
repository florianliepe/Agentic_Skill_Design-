"use client";
import { useState } from "react";
import {
  names,
  levers,
  assumptions,
  evaluateOptions,
  priorities,
  type Action,
} from "@/lib/workforce-options";
import type { WorkGroup, WorkItem } from "@/lib/workforce-tasks";
import type { Settings } from "@/lib/workforce-planner";
import { reportFile } from "@/lib/workforce.mjs";

const descriptions = {
  Build:
    "Upskill and redeploy additional internal capacity. Include backfill or opportunity costs in the monthly budget.",
  Buy: "Recruit qualified capacity. Budget for hiring and payroll, even if demand falls below the planned capacity.",
  Borrow:
    "Use qualified spare hours at other sites. Charged only for hours transferred, plus any fixed fees.",
  Bot: "Redesign eligible tasks using the AI adoption, review time and operating fee from scenario planning.",
  Retain:
    "Protect existing capacity at risk. Retention does not create new positions.",
};
const euro = (x: number) => "€" + Math.round(x).toLocaleString("en-GB");
const dec = (x: number) => Math.round(x * 100) / 100;
function Field({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  const [raw, set] = useState<string | null>(null);
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={raw ?? value}
        onChange={(e) => {
          set(e.target.value);
          if (e.target.value && e.target.validity.valid)
            onChange(+e.target.value);
        }}
        onBlur={() => set(null)}
      />
    </label>
  );
}
type Props = {
  group: WorkGroup;
  groups: WorkGroup[];
  items: WorkItem[];
  settings: Settings;
  base: number;
  pick: (index: number) => void;
  download: (name: string, body: string) => void;
};
export default function Options({
  group,
  groups,
  items,
  settings,
  base,
  pick,
  download,
}: Props) {
  const [inputs, I] = useState(assumptions),
    [terms, T] = useState(levers),
    [weights, W] = useState([4, 3, 3]),
    [mix, M] = useState<Action[]>(["Build", "Borrow"]),
    [focus, F] = useState<Action>("Build");
  const {
    reference,
    options,
    mix: combo,
    before,
    disabled,
  } = evaluateOptions(
    group,
    groups,
    items,
    settings,
    base,
    inputs,
    terms,
    weights,
    mix,
  );
  const labels = [
    "Today",
    "Demand growth",
    "AI redesign",
    "AI + cross-staffing",
  ];
  const max = Math.max(
    1,
    ...[...options, reference, combo].map((x) => x.total),
  );
  const leadMax = Math.max(1, ...options.map((x) => x.lead));
  const lever = terms[focus];
  const change = (p: Partial<typeof lever>) =>
    T({ ...terms, [focus]: { ...lever, ...p } });
  const saving = reference.total - combo.total;
  const active = options[names.indexOf(focus)];
  function save(html: boolean) {
    const headers = [
      "Plan",
      "Active measures",
      "Total EUR",
      "Lead months",
      "Strategic fit %",
      "Gap h/month",
      "Gap FTE",
      "Setup EUR",
      "Operating EUR",
      "Bridge EUR",
      "Residual cover EUR",
      "Transferred h/month",
    ];
    const rows = [reference, ...options, combo].map((x) => [
      x.name,
      x.chosen.join(" + ") ||
        (x === reference
          ? "Baseline"
          : x === combo
            ? "None"
            : "Already included"),
      Math.round(x.total),
      x.lead,
      x.fit,
      dec(x.gap),
      dec(x.gap / settings.hours),
      Math.round(x.setup),
      Math.round(x.operating),
      Math.round(x.bridge),
      Math.round(x.ongoing),
      dec(x.moved),
    ]);
    const scope = [
      group.tasks?"Imported · "+group.area+" · "+group.cohort:"Synthetic demo",
      group.role,
      group.location,
      group.fte + " FTE",
      labels[base],
      settings.horizon + " months",
      new Date().toISOString(),
    ].join(" · ");
    const params = {
      ...settings,
      ...inputs,
      priorities: Object.fromEntries(priorities.map((p, i) => [p, weights[i]])),
      terms,
      tasks: items,
    };
    if (!html) {
      download(
        "workforce-options.csv",
        reportFile(
          [...headers, "Scope", "Assumptions JSON"],
          rows.map((r) => [...r, scope, JSON.stringify(params)]),
          false,
          "",
        ),
      );
      return;
    }
    const assumptionsTable = reportFile(
      ["Assumption", "Value"],
      Object.entries(params).map(([k, v]) => [k, JSON.stringify(v)]),
      true,
      "",
    );
    const text = reportFile(
      headers,
      rows,
      true,
      "Workforce options · " + scope,
    ).replace(
      /<p>Weighted share.*?<\/p>/,
      "<p>Flat monthly demand at the chosen run rate. Cost includes implementation, operations and full gap cover during and after launch. Fit is a weighted judgement on internal expertise, flexibility and continuity. A mix averages its active ratings.</p>",
    );
    download(
      "workforce-options.html",
      text.replace(
        "</html>",
        "<h2>Assumptions</h2><table>" + assumptionsTable.split("<table>")[1],
      ),
    );
  }
  return (
    <div className="wp wo">
      <div className="wi-box">
        <div className="wi-head">
          <h2>Workforce options</h2>
          <div className="actions">
            <button className="secondary" onClick={() => save(true)}>
              HTML report
            </button>
            <button className="secondary" onClick={() => save(false)}>
              CSV
            </button>
          </div>
        </div>
        <div className="wo-base">
          <label>
            Starting scenario
            <select value={base} onChange={(e) => pick(+e.target.value)}>
              {labels.map((s, i) => (
                <option value={i} key={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <div>
            Uncovered after risk<strong>{dec(before.gap)} h / month</strong>
          </div>
          <div>
            Capacity gap<strong>{dec(before.fte)} FTE</strong>
          </div>
          <div>
            Existing plan · {settings.horizon} months
            <strong>{euro(reference.total)}</strong>
          </div>
        </div>
        <p>
          Compare each measure on its own. Tick measures to model a combined
          plan. Select a name to edit its assumptions.
        </p>
        <div className="wp-compare">
          <table className="wo-grid">
            <thead>
              <tr>
                {[
                  "Mix",
                  "Measure",
                  "Total cost · " + settings.horizon + " mo",
                  "Lead time",
                  "Strategic fit",
                  "Gap h/mo",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...options, combo].map((x, i) => {
                const a = names[i],
                  included = a && disabled(a),
                  isMix = i === names.length;
                return (
                  <tr
                    key={x.name}
                    className={
                      isMix ? "wo-combo" : focus === a ? "wo-active" : ""
                    }
                  >
                    <td>
                      {!isMix && (
                        <input
                          type="checkbox"
                          aria-label={"Include " + a}
                          disabled={included}
                          checked={!included && mix.includes(a)}
                          onChange={() =>
                            M(
                              mix.includes(a)
                                ? mix.filter((y) => y !== a)
                                : [...mix, a],
                            )
                          }
                        />
                      )}
                    </td>
                    <th>
                      {isMix ? (
                        "Selected mix"
                      ) : (
                        <button
                          className="text-button"
                          aria-pressed={a === focus}
                          onClick={() => F(a)}
                        >
                          {a}
                        </button>
                      )}
                    </th>
                    {included ? (
                      <td colSpan={4}>Already in the starting scenario</td>
                    ) : (
                      <>
                        <td>
                          {euro(x.total)}
                          <div className="wo-meter">
                            <i style={{ width: (100 * x.total) / max + "%" }} />
                          </div>
                        </td>
                        <td>
                          {x.lead} mo
                          <div className="wo-meter wo-time">
                            <i
                              style={{ width: (100 * x.lead) / leadMax + "%" }}
                            />
                          </div>
                        </td>
                        <td>
                          {x.fit === null ? "—" : x.fit + "%"}
                          <div className="wo-meter wo-fit">
                            <i style={{ width: (x.fit ?? 0) + "%" }} />
                          </div>
                        </td>
                        <td>{dec(x.gap)}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="wi-head wo-result">
          <strong>
            {combo.chosen.join(" + ") || "No additional measures"} ·{" "}
            {dec(combo.gap / settings.hours)} FTE remaining
          </strong>
          <strong>
            {euro(Math.abs(saving))} {saving >= 0 ? "below" : "above"} existing
            plan
          </strong>
        </div>
        <small>
          Setup {euro(combo.setup)} · operations {euro(combo.operating)} ·
          bridge until full launch {euro(combo.bridge)} · later gap cover{" "}
          {euro(combo.ongoing)}
        </small>
      </div>
      <div className="wi-box">
        <div className="wi-head">
          <h2>{focus} assumptions</h2>
          <button
            className="text-button"
            onClick={() => {
              I(assumptions);
              T(levers);
              W([4, 3, 3]);
              M(["Build", "Borrow"]);
            }}
          >
            Reset options
          </button>
        </div>
        <p>
          {descriptions[focus]}{" "}
          {disabled(focus)
            ? "Switch the starting scenario to evaluate this separately."
            : "Standalone change in uncovered hours per month · " +
              dec(active.covered) +
              " h covered."}
        </p>
        <div className="wo-fields" key={focus}>
          <Field
            label="Setup €"
            value={lever.setup}
            max={10000000}
            onChange={(v) => change({ setup: v })}
          />
          <Field
            label="Fixed €/month"
            value={lever.monthly}
            max={1000000}
            onChange={(v) => change({ monthly: v })}
          />
          <Field
            label="Lead months"
            value={lever.lead}
            max={60}
            onChange={(v) => change({ lead: v })}
          />
          {focus === "Build" && (
            <Field
              label="Redeployed FTE"
              value={inputs.build}
              step={0.05}
              max={50}
              onChange={(v) => I({ ...inputs, build: v })}
            />
          )}
          {focus === "Buy" && (
            <Field
              label="Recruited FTE"
              value={inputs.buy}
              step={0.05}
              max={50}
              onChange={(v) => I({ ...inputs, buy: v })}
            />
          )}
          {focus === "Retain" && (
            <Field
              label="At-risk share saved %"
              value={inputs.protect}
              onChange={(v) => I({ ...inputs, protect: v })}
            />
          )}
          {priorities.map((name, i) => (
            <Field
              key={name}
              label={name + " · 1–5"}
              value={lever.ratings[i]}
              min={1}
              max={5}
              onChange={(v) =>
                change({
                  ratings: lever.ratings.map((r, j) => (i === j ? v : r)),
                })
              }
            />
          ))}
        </div>
        <h3>Shared assumptions</h3>
        <div className="wo-fields">
          <Field
            label="Local capacity at risk %"
            value={inputs.risk}
            onChange={(v) => I({ ...inputs, risk: v })}
          />
          {priorities.map((name, i) => (
            <Field
              key={name}
              label={name + " weight"}
              value={weights[i]}
              min={1}
              max={5}
              onChange={(v) => W(weights.map((w, j) => (i === j ? v : w)))}
            />
          ))}
        </div>
        <details>
          <summary>How to interpret this comparison</summary>
          <p>
            Each month uses the same scenario workload. Risk reduces available
            home capacity from month one. Retain offsets only that loss. Bot
            reruns eligible tasks including review. Borrow reuses the same donor
            pools. Build and Buy add separate qualified capacity, capped at the
            remaining gap. Edit the budget when changing FTE.
          </p>
          <p>
            Setup is paid upfront. Recurring costs begin after each lead time.
            Full launch is the longest lead in the mix. External cover pays for
            every uncovered hour. Gap measures residual work before that cover.
            Existing payroll is excluded. Strategic fit is a weighted workshop
            rating divided by five, independent of coverage. Mix ratings are
            averaged. Changes stay in this tab.
          </p>
        </details>
      </div>
    </div>
  );
}
