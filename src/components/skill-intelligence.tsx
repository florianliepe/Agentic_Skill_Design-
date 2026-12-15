"use client";
import {skillLabel,publicText} from '@/lib/skill-label.mjs';
import { useMemo, useState } from "react";
import type { Case, Role, Skill, Workspace } from "@/lib/sbo-types";
import { intelligenceRows } from "@/lib/intelligence-model.mjs";
import { ProfileExplorer, ProfileVisuals } from "./profile-explorer";
import { SearchPicker } from "./search-picker";
import { SkillGrid } from "./skill-grid";
export function SkillIntelligence({
  workspace,
  current,
  onSelectCase,
  onInspect,
  onInspectSkill,
}: {
  workspace: Workspace;
  current: Case | null;
  onSelectCase: (id: string) => void;
  onInspect: (r: Role) => void;
  onInspectSkill: (s: Skill) => void;
}) {
  const [tab, setTab] = useState("Skill heatmap"),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState("All"),
    [page, setPage] = useState(0);
  const rows = useMemo(
    () =>
      intelligenceRows(workspace, true).filter(
        (r) =>
          (category === "All" || r.category === category) &&
          `${r.name} ${r.category} ${r.family} ${skillLabel(r.skillId || "",r.category)}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [workspace, category, query],
  );
  return (
    <>
      <div className="segmented">
        {["Skill heatmap", "Catalogue assessment", "Skill profiles"].map(
          (t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => {
                setTab(t);
                setPage(0);

              }}
            >
              {t}
            </button>
          ),
        )}
      </div>
      {tab === "Skill heatmap" ? (
        <SkillGrid workspace={workspace} />
      ) : tab === "Skill profiles" ? (
        <>
          <section className="panel">
            <h2>Compare and inspect saved skill profiles</h2>
            <SearchPicker
              label="Profile case"
              value={current?.id || ""}
              options={workspace.cases
                .filter((c) => !c.archivedAt)
                .map((c) => ({
                  id: c.id,
                  label: c.title,
                  detail: c.unit + " · v" + c.version,
                }))}
              onChange={onSelectCase}
            />
          </section>
          {current && (
            <>
              <ProfileExplorer
                workspace={workspace}
                current={current}
                onInspect={onInspect}
              />
              <ProfileVisuals current={current} workspace={workspace} />
            </>
          )}
        </>
      ) : (
        <>
          <section className="panel">
            <h2>{tab}</h2>
            <p>
              {
                "Assess catalogue completeness and applicability before comparing people or departments. Proficiency anchors belong to each skill; catalogue presence is not an assessment of organisational capability."
              }
            </p>
            <div className="form-grid">
              <label className="field">
                <span>Search skills / clusters</span>
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(0);
                  }}
                />
              </label>
              <label className="field">
                <span>Skill category</span>
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPage(0);
                  }}
                >
                  <option>All</option>
                  {[...new Set(workspace.skills.map((s) => s.category))].map(
                    (c) => (
                      <option key={c}>{c}</option>
                    ),
                  )}
                </select>
              </label>
            </div>
          </section>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Skill / cluster</th>
                  <th>Category</th>
                  <th>Own proficiency anchors</th>
                  <th>Profile coverage</th>
                  <th>Status & source</th>
                  <th>Inspect</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(page * 35, page * 35 + 35).map((r) => (
                  <tr key={r.key}>
                    <td>
                      {r.name}
                      <small className="block">{r.family}</small>
                    </td>
                    <td>{r.category}</td>
                    <td>
                      {r.anchors.filter(Boolean).length === 4
                        ? "Four anchors available"
                        : "Anchors need clarification"}
                    </td>
                    <td>
                      {
                        workspace.cases.filter(
                          (c) =>
                            !c.archivedAt &&
                            c.requirements.some(
                              (req) => req.skillId === r.skillId,
                            ),
                        ).length
                      }{" "}
                      linked profiles
                    </td>
                    <td>
                      {r.status}
                      <small className="block">{publicText(r.sourceRef,workspace.skills)}</small>
                    </td>
                    <td>
                      {r.skillId && (
                        <button
                          className="text-button"
                          onClick={() => {
                            const s = workspace.skills.find(
                              (s) => s.id === r.skillId,
                            );
                            if (s) onInspectSkill(s);
                          }}
                        >
                          Inspect definition
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="toolbar">
            <span>
              {rows.length} skills · page {page + 1}
            </span>
            <button
              className="secondary"
              disabled={!page}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </button>
            <button
              className="secondary"
              disabled={(page + 1) * 35 >= rows.length}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </>
  );
}
