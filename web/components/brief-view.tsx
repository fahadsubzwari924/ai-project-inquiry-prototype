"use client";

import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { RUN_LABEL, plural, type Analysis, type BriefDetail } from "@/lib/types";
import { QuestionList } from "@/components/question-list";
import { useToast } from "@/components/toast";
import { BackLink, Chip, ConfirmPanel, Disclosure, ErrorBox, InfoTip, RunsChip, Step, btn, useFocusHeading } from "@/components/ui";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "notfound" }
  | { kind: "ready"; brief: BriefDetail };

const RUN_ERROR = "The analysis couldn't run. Your edits are saved.";
const NEEDS_RUN = new Set(["Not analysed", "Brief changed", "Timed out", "Failed"]);

function historyLine(b: BriefDetail): string {
  const imports = b.imports.filter((i) => i.source !== "Added in app");
  if (!imports.length) {
    const added = b.imports.find((i) => i.source === "Added in app");
    return added ? `Added in app on ${added.imported_on}.` : "";
  }
  const parts = imports.map((i) => `${i.source} ${i.imported_on}`).join(", ");
  if (imports.length === 1) return `Imported once (${parts}).`;
  return `Imported ${imports.length} times (${parts}). No duplicates.`;
}

export function BriefView({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [running, setRunning] = useState(false);
  const [runMessage, setRunMessage] = useState("");
  const [timeoutDemo, setTimeoutDemo] = useState(false);
  const [decisionPending, setDecisionPending] = useState(false);
  const [deleting, setDeleting] = useState<"closed" | "open" | "pending">("closed");
  const [deleteError, setDeleteError] = useState("");
  const runBusy = useRef(false);
  const heading = useFocusHeading(state.kind === "ready");
  const path = `/briefs/${encodeURIComponent(id)}`;

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setState({ kind: "loading" });
      const res = await api<BriefDetail>(path, { fallback: "Couldn't load this brief. Please try again." });
      if (res.ok) setState({ kind: "ready", brief: res.data });
      else if (res.status === 404) setState({ kind: "notfound" });
      else if (!quiet) setState({ kind: "error", message: res.message });
    },
    [path],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const setBrief = useCallback((brief: BriefDetail) => setState({ kind: "ready", brief }), []);

  async function run() {
    if (runBusy.current) return;
    runBusy.current = true;
    setRunning(true);
    setRunMessage("");
    const simulate = timeoutDemo ? "timeout" : undefined;
    setTimeoutDemo(false); // the demo checkbox only applies to one run
    const res = await api<BriefDetail>(`${path}/run`, { method: "POST", simulate, fallback: RUN_ERROR });
    if (res.ok) {
      setBrief(res.data);
      toast(res.data.analysis?.matches.length ? "Analysis finished." : "Analysis finished. No past project fits this brief.");
    } else {
      setRunMessage(res.message || RUN_ERROR);
      // A timeout or failure changes the run status; a refused run (429) leaves the brief as it was.
      if (res.status !== 429 && res.status !== 409) await load(true);
    }
    runBusy.current = false;
    setRunning(false);
  }

  async function decide(decision: BriefDetail["decision"]) {
    if (decisionPending) return;
    setDecisionPending(true);
    const res = await api<BriefDetail>(path, { method: "PATCH", body: JSON.stringify({ decision }) });
    setDecisionPending(false);
    if (res.ok) setBrief(res.data);
    else toast(res.message);
  }

  async function remove() {
    setDeleting("pending");
    setDeleteError("");
    const res = await api(path, { method: "DELETE", fallback: "Couldn't delete this brief. Please try again." });
    if (!res.ok) {
      setDeleting("open");
      setDeleteError(res.message);
      return;
    }
    toast(`Brief ${id} deleted.`);
    router.push("/");
  }

  if (state.kind === "notfound") notFound();

  if (state.kind === "loading") return <BriefSkeleton />;
  if (state.kind === "error")
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <BackLink href="/">All inquiries</BackLink>
        <ErrorBox message={state.message} onRetry={() => void load()} />
      </div>
    );

  const b = state.brief;
  const a = b.analysis;
  const needsRun = !a || NEEDS_RUN.has(b.run_status);
  const runLabel = RUN_LABEL[b.run_status] ?? "Run analysis";
  const history = historyLine(b);
  // One short line per step: what the AI did, and what you do now.
  const actor = a?.mode === "keyword" ? "The keyword search" : "The AI";
  const nMatches = a?.matches.length ?? 0;
  const hint1 = a
    ? `${actor} split the brief into what the client asks for. Read it and check nothing is missing.`
    : "Read the brief. Run the analysis in step 2 and the AI lists what the client asks for.";
  const hint2 = !a
    ? "The AI hasn't searched yet. Run the analysis to find matching past projects."
    : nMatches
      ? `${actor} found ${plural(nMatches, "matching past project")} in your library. Open a source record to check it.`
      : `${actor} found no past project that fits. Decide if it's still worth a quote.`;
  const hint4 = "The AI doesn't decide for you. Mark it for follow-up or pass; nothing is sent to the client.";

  const runButton = (
    <button
      type="button"
      onClick={() => void run()}
      disabled={running}
      className={needsRun ? btn.primary : btn.secondary}
    >
      {running ? "Running analysis..." : runLabel}
    </button>
  );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <BackLink href="/">All inquiries</BackLink>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm text-muted">{b.id}</span>
              <Chip label={b.chip} />
            </div>
            <h1 ref={heading} tabIndex={-1} dir="auto" className="mt-2 text-2xl font-semibold tracking-tight break-words sm:text-3xl">
              {b.title}
            </h1>
            <p dir="auto" className="mt-2 text-sm break-words text-muted">
              {b.client_type || "Client type not stated"} · Received {b.received_at} · {b.budget || "Budget not stated"}
            </p>
          </div>
          <div className="shrink-0">
            <RunsChip runsLeft={b.runs_left} runsLimit={b.runs_limit} />
          </div>
        </div>
        {b.run_status === "Brief changed" && (
          <p className="rounded-md bg-warn-soft px-4 py-3 text-sm font-medium text-warn">
            Brief changed since the last run. Run again to refresh matches.
          </p>
        )}
      </div>

      {/* 1. The brief */}
      <Step n={1} id="step-brief" title="The brief" hint={hint1}>
        <p dir="auto" className="whitespace-pre-wrap break-words text-base leading-relaxed">
          {b.brief_text}
        </p>
        <div className="rounded-md bg-subtle p-4">
          <h3 className="text-sm font-semibold">What they&apos;re asking for</h3>
          {a && a.requirements.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-3">
              {a.requirements.map((r, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span
                    aria-hidden
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${r.covered_by.length ? "bg-success" : "bg-border"}`}
                  />
                  <span className="min-w-0">
                    <span dir="auto" className="block break-words">{r.text}</span>
                    <span className="mt-0.5 block text-xs text-muted">
                      {r.covered_by.length ? (
                        <>
                          Covered by{" "}
                          {r.covered_by.map((pid, j) => (
                            <span key={pid}>
                              {j > 0 && ", "}
                              <Link
                                href={`/projects/${encodeURIComponent(pid)}?from=${encodeURIComponent(b.id)}`}
                                className="inline-flex min-h-6 items-center font-mono text-accent hover:underline"
                              >
                                {pid}
                              </Link>
                            </span>
                          ))}
                        </>
                      ) : (
                        "Not covered by a past project"
                      )}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">
              {a ? "No requirements were found in this brief." : "Run the analysis in step 2 to list them."}
            </p>
          )}
        </div>
      </Step>

      {/* 2. Matching past projects */}
      <Step
        n={2}
        id="step-evidence"
        title="Matching past projects"
        hint={hint2}
        aside={
          a && (
            <span className="inline-flex items-center">
              <span className="rounded-full bg-subtle px-2.5 py-1 text-xs font-medium text-muted">{a.label}</span>
              <InfoTip label={`About "${a.label}"`}>{LABEL_HELP[a.mode]}</InfoTip>
            </span>
          )
        }
      >
        <Evidence analysis={a} briefId={b.id} />

        <div className="flex flex-col gap-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center gap-3">
            {runButton}
            {!running && (
              <span className="text-sm text-muted">
                {needsRun ? "Finds matching past projects and questions. Uses one run." : "Runs the analysis again. Your questions and decision stay."}
              </span>
            )}
          </div>
          {running && (
            <p role="status" className="text-sm text-muted">
              Reading the brief and searching your project library. This can take up to a minute.
            </p>
          )}
          {runMessage && (
            <p role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
              {runMessage}
            </p>
          )}
          {!runMessage && !running && b.run_status === "Timed out" && (
            <p className="rounded-md bg-warn-soft px-4 py-3 text-sm text-warn">
              The last run timed out. Your edits are saved. Click &quot;Retry run&quot; to try again.
            </p>
          )}
          {!runMessage && !running && b.run_status === "Failed" && (
            <p className="rounded-md bg-warn-soft px-4 py-3 text-sm text-warn">
              The last run couldn&apos;t finish. Your edits are saved. Click &quot;Retry run&quot; to try again.
            </p>
          )}
          <div className="flex flex-col gap-3">
            {a && (
              <Disclosure summary={<>How these were found <span className="font-normal text-muted">({plural(a.tool_calls.length, "tool call")})</span></>}>
                <ol className="flex list-decimal flex-col gap-2 pl-5">
                  {a.tool_calls.map((t, i) => (
                    <li key={i} className="break-words">
                      <code className="font-mono text-xs">
                        {t.tool}(&quot;{t.input}&quot;)
                      </code>{" "}
                      <span className="text-muted">→ {t.result}</span>
                    </li>
                  ))}
                </ol>
                {a.finished_on && <p className="mt-3 text-xs text-muted">Finished on {a.finished_on}.</p>}
              </Disclosure>
            )}
            <Disclosure summary="Demo controls">
              <label className="inline-flex min-h-10 items-center gap-3">
                <input
                  type="checkbox"
                  checked={timeoutDemo}
                  onChange={(e) => setTimeoutDemo(e.target.checked)}
                  disabled={running}
                  className="size-6 accent-accent"
                />
                Demo: make the next run time out
              </label>
              <p className="mt-1 text-muted">
                Shows what happens when the AI service doesn&apos;t answer: after 3 seconds you get a message, your
                questions and decision stay, and &quot;Retry run&quot; tries again. It doesn&apos;t use a run.
              </p>
            </Disclosure>
          </div>
        </div>
      </Step>

      {/* 3. Questions to ask */}
      <QuestionList brief={b} onChange={setBrief} />

      {/* 4. Your decision */}
      <Step n={4} id="step-decision" title="Your decision" hint={hint4} aside={<Chip label={b.decision} />}>
        <div className="flex flex-wrap gap-3">
          {b.decision !== "Follow up" && (
            <button
              type="button"
              disabled={decisionPending}
              onClick={() => void decide("Follow up")}
              className={needsRun || b.decision !== "Open" ? btn.secondary : btn.primary}
            >
              Mark for follow-up
            </button>
          )}
          {b.decision !== "Passed" && (
            <button type="button" disabled={decisionPending} onClick={() => void decide("Passed")} className={btn.secondary}>
              Pass
            </button>
          )}
          {b.decision !== "Open" && (
            <button type="button" disabled={decisionPending} onClick={() => void decide("Open")} className={btn.secondary}>
              Undo
            </button>
          )}
        </div>
        {b.decision === "Follow up" && (
          <p className="rounded-md bg-success-soft px-4 py-3 text-sm text-success">Nothing is sent to the client. Contact them yourself.</p>
        )}
      </Step>

      <Disclosure summary="Brief details">
        <div className="flex flex-col items-start gap-3">
          <p className="text-muted">
            Source: {b.source}. {history}
          </p>
          <button
            type="button"
            onClick={() => setDeleting("open")}
            className="inline-flex min-h-10 items-center rounded-md px-3 text-sm font-medium text-danger transition hover:bg-danger-soft"
          >
            Delete brief
          </button>
        </div>
      </Disclosure>

      {deleting !== "closed" && (
        <ConfirmPanel
          title={`Delete ${b.id}?`}
          confirmLabel="Delete brief"
          pendingLabel="Deleting..."
          pending={deleting === "pending"}
          error={deleteError}
          onConfirm={() => void remove()}
          onCancel={() => {
            setDeleting("closed");
            setDeleteError("");
          }}
        >
          This removes the brief, its questions and its runs from this workspace. It can&apos;t be undone.
        </ConfirmPanel>
      )}
    </div>
  );
}

const LABEL_HELP: Record<Analysis["mode"], string> = {
  sample: "Stored sample output for this sample brief. Click \"Run again\" for a fresh analysis.",
  keyword: "No AI was used. The same two tools searched your library by keywords, and the questions come from fixed rules.",
  ai: "Claude read the brief and searched this workspace's project library with two tools. Only projects it opened are kept as matches.",
};

function Evidence({ analysis: a, briefId }: { analysis: Analysis | null; briefId: string }) {
  const dropped = a?.dropped_ids ?? [];
  return (
    <>
      {!a && (
        <p className="rounded-md bg-subtle px-4 py-3 text-sm text-muted">
          Not analysed yet. Run the analysis to search your project library for matching past projects.
        </p>
      )}

      {a && a.matches.length === 0 && (
        <div className="rounded-md bg-subtle p-4">
          <p className="font-medium">No past project fits this brief.</p>
          {a.no_match_note && (
            <p dir="auto" className="mt-1 text-sm text-muted">
              {a.no_match_note}
            </p>
          )}
        </div>
      )}

      {a && a.matches.length > 0 && (
        <ol className="flex flex-col gap-3">
          {a.matches.map((m) => (
            <li key={m.project_id} className="rounded-md border border-border p-4 transition hover:border-accent">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p dir="auto" className="min-w-0 font-medium break-words">
                  {m.deleted ? "Source record deleted" : m.title}
                </p>
                <span className="font-mono text-xs text-muted">{m.project_id}</span>
              </div>
              <p className="mt-3 text-xs font-medium uppercase tracking-wide text-muted">Why it matches</p>
              <p dir="auto" className="mt-1 text-sm break-words">
                {m.why}
              </p>
              {m.deleted ? (
                <p className="mt-3 text-sm text-muted">This project was deleted from the library.</p>
              ) : (
                <Link
                  href={`/projects/${encodeURIComponent(m.project_id)}?from=${encodeURIComponent(briefId)}`}
                  className="mt-2 inline-flex min-h-9 items-center gap-1 text-sm font-medium text-accent hover:underline"
                >
                  Open source record
                </Link>
              )}
            </li>
          ))}
        </ol>
      )}

      {dropped.length > 0 && (
        <p className="text-sm text-muted">
          {plural(dropped.length, "suggestion")} removed: {dropped.join(", ")} {dropped.length === 1 ? "isn't" : "aren't"} in the
          project library.
        </p>
      )}
    </>
  );
}

function BriefSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading brief" className="mx-auto flex max-w-3xl animate-pulse flex-col gap-6">
      <div className="h-4 w-32 rounded-sm bg-border" />
      <div className="h-9 w-3/4 rounded-md bg-border" />
      <div className="h-64 rounded-lg bg-border" />
      <div className="h-64 rounded-lg bg-border" />
    </div>
  );
}
