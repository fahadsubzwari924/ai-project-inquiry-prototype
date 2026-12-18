// Mirrors the FastAPI responses in app/api (common.py brief_summary / brief_detail, agent.py project_dict).

export type RunStatus = "Not analysed" | "Analysed" | "No match" | "Timed out" | "Failed" | "Brief changed";
export type Decision = "Open" | "Follow up" | "Passed";

export type BriefSummary = {
  id: string;
  received_at: string;
  client_type: string;
  title: string;
  budget: string;
  run_status: RunStatus;
  decision: Decision;
  chip: string;
  match_count: number;
};

export type BriefList = { briefs: BriefSummary[]; runs_left: number; runs_limit: number };

export type Requirement = { text: string; covered_by: string[] };
export type Match = { project_id: string; why: string; title: string | null; deleted: boolean };
export type ToolCall = { tool: string; input: string; result: string };
export type Question = { id: number; text: string; reason: string; origin: "ai" | "edited" | "added" };

export type Analysis = {
  mode: "sample" | "keyword" | "ai";
  label: string;
  requirements: Requirement[];
  matches: Match[];
  no_match_note: string;
  dropped_ids: string[];
  tool_calls: ToolCall[];
  finished_on: string | null;
};

export type BriefDetail = BriefSummary & {
  source: string;
  brief_text: string;
  run_status_at: string | null;
  is_sample: boolean;
  running: boolean;
  analysis: Analysis | null;
  questions: Question[];
  imports: { source: string; imported_on: string; outcome: string }[];
  runs_left: number;
  runs_limit: number;
};

export type Project = {
  id: string;
  title: string;
  client_type: string;
  finished_on: string | null;
  summary: string;
  capabilities: string[];
  integrations: string[];
  lesson: string;
};

export type ProjectList = { projects: Project[]; limit: number };

export type Workspace = {
  import_token: string;
  brief_count: number;
  project_count: number;
  runs_left: number;
  runs_limit: number;
};

export type ImportResult = {
  created: number;
  updated: number;
  unchanged: number;
  skipped: string[];
  rows: { id: string; outcome: "new" | "updated" | "unchanged" }[];
};

// POST /api/import/pull: the same result, plus where the briefs came from.
export type PullResult = ImportResult & { fetched?: number; source?: string; source_path?: string };

export const RUN_LABEL: Record<RunStatus, string> = {
  "Not analysed": "Run analysis",
  Analysed: "Run again",
  "No match": "Run again",
  "Brief changed": "Run again",
  "Timed out": "Retry run",
  Failed: "Retry run",
};

export const QUESTION_ORIGIN: Record<Question["origin"], string> = {
  ai: "From AI",
  edited: "Edited by you",
  added: "Added by you",
};

export function plural(n: number, word: string, many?: string): string {
  return `${n} ${n === 1 ? word : (many ?? `${word}s`)}`;
}
