"use client";
import {skillLabel} from '@/lib/skill-label.mjs';
import { useState, useRef } from "react";
import {
  intelligenceCell,
  intelligenceRows,
  intelligenceScopes,
} from "@/lib/intelligence-model.mjs";
import { productMatrix } from "@/lib/product-matrix.mjs";
import type { Workspace } from "@/lib/sbo-types";

const metrics = [
  "current",
  "target",
  "gap",
  "coverage",
  "impact",
  "relevance",
  "urgency",
  "confidence",
];
type Source = Workspace | typeof productMatrix;
type Column = { id: string; label: string };
type Row = ReturnType<typeof intelligenceRows>[number];
export function SkillGrid({
  workspace,
  pinned,
}: {
  workspace: Workspace;
  pinned?: Column[];
}) {
  const [demo, setDemo] = useState(!pinned && workspace.mode === "demo");
  return (
    <section className="panel skill-grid">
      {!pinned && (
        <div className="grid-line">
          <div className="segmented">
            <button aria-pressed={!demo} onClick={() => setDemo(false)}>
              Workspace
            </button>
            <button aria-pressed={demo} onClick={() => setDemo(true)}>
              Product roles demo
            </button>
          </div>
          <small>
            {demo
              ? "Fictional levels · 8 roles · read-only"
              : "Saved profiles and scoped research"}
          </small>
        </div>
      )}
      <Matrix
        key={demo ? "demo" : JSON.stringify(pinned)}
        data={demo ? productMatrix : workspace}
        demo={demo}
        pinned={pinned}
      />
    </section>
  );
}
function Matrix({
  data,
  demo,
  pinned,
}: {
  data: Source;
  demo: boolean;
  pinned?: Column[];
}) {
  const [kind, setKind] = useState(pinned ? "profile" : "role"),
    [metric, setMetric] = useState(demo ? "current" : "target");
  const [search, setSearch] = useState(""),
    [category, setCategory] = useState(""),
    [all, setAll] = useState(false);
  const [ids, setIds] = useState<string[] | null>(null),
    [page, setPage] = useState(0);
  const [focus, setFocus] = useState<{ row: Row; col: Column } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const scopes = pinned ?? intelligenceScopes(data, kind);
  const cols =
    ids === null
      ? scopes.slice(0, 8)
      : scopes.filter((c) => ids.includes(c.id));
  const matches = intelligenceRows(data, all).filter(
    (r) =>
      (!category || category === r.category) &&
      [r.name, r.family, r.category, skillLabel(r.skillId||"",r.category)]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  function readCell(row:Row, col:Column) {
    return pinned && col.id.startsWith("jrd:")
      ? intelligenceCell(data,row,"role",col.id.slice(4),metric)
      : intelligenceCell(data,row,kind,col.id,metric);
  }
  const rows = all
    ? matches
    : matches.filter((r) =>
        cols.some(
          (c) => readCell(r,c).details.length,
        ),
      );
  const size = 35,
    last = Math.max(0, Math.ceil(rows.length / size) - 1),
    index = Math.min(page, last);
  const detail =
    focus && readCell(focus.row,focus.col);
  const scale =
    metric === "gap"
      ? [0, 1, 2, 3]
      : metric === "coverage"
        ? ["sufficient", "partial", "insufficient"]
        : ["target", "current"].includes(metric)
          ? [1, 2, 3, 4]
          : [1, 2, 3, 4, 5];
  const shade = (v: string) =>
    ["pale", "light", "mid", "deep", "dark"][
      Math.round((scale.map(String).indexOf(v) * 4) / (scale.length - 1))
    ] || "";
  const chosen = cols.map((c) => c.id);
  return (
    <>
      <div className="grid-line">
        {!pinned && (
          <select
            aria-label="Compare by"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setIds(null);
              setPage(0);
            }}
          >
            <option value="role">Job roles</option>
            <option value="profile">Skill profiles</option>
            <option value="business">Business areas</option>
          </select>
        )}
        <div className="segmented">
          {metrics.slice(0, 3).map((m) => (
            <button
              key={m}
              aria-pressed={metric === m}
              onClick={() => {
                setMetric(m);
                setPage(0);
              }}
            >
              {m[0].toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>
        {!demo && !pinned && (
          <select
            aria-label="Additional metric"
            value={metrics.slice(3).includes(metric) ? metric : ""}
            onChange={(e) => {
              setMetric(e.target.value);
              setPage(0);
            }}
          >
            <option value="" disabled>
              More metrics
            </option>
            {metrics.slice(3).map((m) => (
              <option key={m} value={m}>
                {m === "impact" ? "Business impact" : m}
              </option>
            ))}
          </select>
        )}
        <input
          type="search"
          aria-label="Search skills"
          placeholder="Search skills…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        <select
          aria-label="Skill category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(0);
          }}
        >
          <option value="">All categories</option>
          {[...new Set(matchesForCategories(data))].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      {!pinned && (
        <details>
          <summary>
            Columns & filters · {cols.length} of {scopes.length} selected
          </summary>
          <div className="actions">
            <button className="text-button" onClick={() => setIds(null)}>
              First eight
            </button>
            <button className="text-button" onClick={() => setIds([])}>
              Clear selection
            </button>
            {!demo && (
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={all}
                  onChange={(e) => {
                    setAll(e.target.checked);
                    setPage(0);
                  }}
                />
                Include unmapped catalogue skills
              </label>
            )}
          </div>
          <div className="scope-selector">
            {scopes.map((c) => (
              <label key={c.id} className="checkbox">
                <input
                  type="checkbox"
                  checked={chosen.includes(c.id)}
                  onChange={(e) => {
                    setIds(
                      e.target.checked
                        ? [...chosen, c.id]
                        : chosen.filter((id) => id !== c.id),
                    );
                    setPage(0);
                  }}
                />
                {c.label}
              </label>
            ))}
          </div>
        </details>
      )}
      <div className="grid-key">
        <b>{rows.length} skills</b>
        {metric === "gap"
          ? "Missing levels"
          : metric === "coverage"
            ? "Coverage"
            : scale.length === 5
              ? "Research estimate"
              : "Proficiency"}{" "}
        {scale.map((n) => (
          <span key={n} className={shade(String(n))}>
            {n}
          </span>
        ))}{" "}
        <small>— unmapped · ? unknown · Mixed = different values</small>
      </div>
      {cols.length && rows.length ? (
        <div className="grid-scroll">
          <table
            aria-label={"Skill comparison by " + kind + " · " + metric}
            style={{ minWidth: 190 + cols.length * 94 }}
          >
            <thead>
              <tr>
                <th scope="col">Skill</th>
                {cols.map((c) => (
                  <th key={c.id} scope="col">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(index * size, (index + 1) * size).map((row) => (
                <tr key={row.key}>
                  <th scope="row">{row.name}</th>
                  {cols.map((col) => {
                    const cell = readCell(row,col);
                    return (
                      <td key={col.id}>
                        <button
                          className={shade(cell.label) || cell.tone}
                          aria-label={[
                            row.name,
                            col.label,
                            metric,
                            cell.label,
                          ].join(" · ")}
                          onClick={() => {
                            setFocus({ row, col });
                            dialog.current?.showModal();
                          }}
                        >
                          {cell.label === "Not mapped"
                            ? "—"
                            : cell.label === "Unknown"
                              ? "?"
                              : cell.label}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="callout">
          {!cols.length
            ? "Select columns or open the product roles demo."
            : "No matching skill evidence. Check filters, select a different metric or use a mapped profile."}
        </p>
      )}
      {last > 0 && (
        <div className="toolbar">
          <button
            className="secondary"
            disabled={!index}
            onClick={() => setPage(index - 1)}
          >
            Previous
          </button>
          {index + 1} / {last + 1}
          <button
            className="secondary"
            disabled={index === last}
            onClick={() => setPage(index + 1)}
          >
            Next
          </button>
        </div>
      )}
      <dialog ref={dialog} aria-label="Skill evidence">
        <button className="secondary" onClick={() => dialog.current?.close()}>
          Close
        </button>
        {focus && detail && (
          <>
            <h2>{focus.row.name}</h2>
            <b>
              {focus.col.label} · {metric} · {detail.label}
            </b>
            {detail.details.map((d, i) => (
              <article key={i}>
                <h3>{d.caseTitle}</h3>
                {"current" in d && (
                  <p>
                    Current {d.current ?? "?"} {d.currentAnchor} → Target{" "}
                    {d.target ?? "?"} {d.targetAnchor}
                  </p>
                )}
                <p>
                  {d.task} · {d.context}
                </p>
                {d.sourceUrl && (
                  <a href={d.sourceUrl} target="_blank" rel="noreferrer">
                    Source evidence ↗
                  </a>
                )}
              </article>
            ))}
            {!detail.details.length && (
              <p>No mapped evidence for this combination.</p>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
function matchesForCategories(data: Source) {
  return intelligenceRows(data, true).map((r) => r.category);
}
