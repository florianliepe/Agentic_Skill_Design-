import { productMatrix } from "./product-matrix.mjs";

export type WorkGroup = {
  id?: string;
  cohort?: string;
  tasks?: WorkItem[];
  role: string;
  location: string;
  area: string;
  fte: number;
  skills: { skill: string; current: number | null }[];
};
export type WorkItem = {
  locked?: boolean;
  name: string;
  skill: string;
  level: number;
  volume: number;
  minutes: number;
  potential: number;
  review: number;
  control: string;
  transferable: boolean;
};

const playbooks: Record<string, [string, number][]> = {
  "Release Train Engineer": [
    ["Collect delivery metrics", 3],
    ["Map cross-team dependencies", 1],
    ["Prepare release plan", 0],
    ["Facilitate planning", 2],
    ["Approve escalation route", 6],
  ],
  "Product Owner": [
    ["Cluster discovery feedback", 4],
    ["Draft acceptance criteria", 14],
    ["Prioritise the backlog", 5],
    ["Analyse product outcomes", 7],
    ["Confirm release scope", 6],
  ],
  "Scrum Master": [
    ["Collect flow metrics", 3],
    ["Identify blockers", 1],
    ["Prepare sprint plan", 0],
    ["Facilitate retrospective", 2],
    ["Agree team actions", 6],
  ],
  Developer: [
    ["Clarify requirements", 14],
    ["Draft API contract", 11],
    ["Implement feature", 8],
    ["Run regression checks", 10],
    ["Approve code review", 8],
  ],
  "Solution Engineer": [
    ["Trace requirements", 14],
    ["Draft solution options", 9],
    ["Specify interfaces", 11],
    ["Validate integration", 10],
    ["Sign off architecture", 9],
  ],
  "Data Modeler": [
    ["Profile source data", 13],
    ["Draft entity model", 12],
    ["Map interfaces", 11],
    ["Validate data rules", 13],
    ["Approve schema", 12],
  ],
  "Business Analyst": [
    ["Consolidate interviews", 6],
    ["Model current process", 15],
    ["Specify business rules", 14],
    ["Validate outcomes", 7],
    ["Confirm requirements", 14],
  ],
  "Business Process Designer": [
    ["Map process steps", 15],
    ["Find bottlenecks", 3],
    ["Design future workflow", 16],
    ["Test process outcomes", 7],
    ["Approve process change", 6],
  ],
};

export function tasksFor(group: WorkGroup): WorkItem[] {
  if (group.tasks) return group.tasks;
  const minutes = [30, 45, 60, 30, 30];
  return playbooks[group.role].map(([name, index], i) => ({
    name,
    skill: productMatrix.skills[index].name,
    level: [2, 2, 3, 2, 2][i],
    volume: group.fte * [50, 48, 32, 54, 30][i],
    minutes: minutes[i],
    potential: [70, 55, 25, 60, 0][i],
    review: [4, 6, 8, 5, 0][i],
    control: [
      "Check source coverage",
      "Verify against source",
      "Resolve exceptions",
      "Validate evidence",
      "Human sign-off",
    ][i],
    transferable: i !== 4,
  }));
}
