"use client";

import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { RUN_LABEL, plural, type Analysis, type BriefDetail } from "@/lib/types";
import { QuestionList } from "@/components/question-list";
import { useToast } from "@/components/toast";
import { Chip, ConfirmPanel, ErrorBox, InfoTip, UsageStrip, btn, useFocusHeading } from "@/components/ui";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "notfound" }
  | { kind: "ready"; brief: BriefDetail };

const RUN_ERROR = "The analysis couldn't run. Your edits are saved.";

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
      setRunMessage(res.status === 0 ? res.message : res.message || RUN_ERROR);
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
      <div className="flex flex-col gap-4">
        <Link href="/" className="text-sm font-medium text-accent hover:underline">
          Back to inquiries
        </Link>
        <ErrorBox message={state.message} onRetry={() => void load()} />
      </div>
    );

  const b = state.brief;
  const a = b.analysis;
  const runLabel = RUN_LABEL[b.run_status] ?? "Run analysis";
  const history = historyLine(b);

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3">
        <Link href="/" className="w-fit text-sm font-medium text-accent hover:underline">
          Back to inquiries
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm text-muted">{b.id}</span>
              <Chip label={b.chip} />
            </div>
            <h1 ref={heading} tabIndex={-1} dir="auto" className="mt-1 text-2xl font-semibold tracking-tight break-words outline-none sm:text-3xl">
              {b.title}
            </h1>
            <p dir="auto" className="mt-2 text-sm break-words text-muted">
              {b.client_type || "Client type not stated"} · Received {b.received_at} · {b.budget || "Budget not stated"}
            </p>
            {history && <p className="mt-1 text-sm text-muted">{history}</p>}
          </div>
          <button
            type="button"
            onClick={() => setDeleting("open")}
            className="inline-flex min-h-9 w-fit shrink-0 items-center rounded-md px-2 text-sm font-medium text-danger hover:bg-surface"
          >
            Delete brief
          </button>
        </div>
      </div>

      {/* Run bar */}
      <section aria-label="Analysis" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:px-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => void run()} disabled={running} className={btn.primary}>
              {running ? "Running analysis..." : runLabel}
            </button>
            <label className="inline-flex min-h-8 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={timeoutDemo}
                onChange={(e) => setTimeoutDemo(e.target.checked)}
                disabled={running}
                className="size-4 accent-accent"
              />
              Demo: make the next run time out
            </label>
            <InfoTip label="About the timeout demo">
              Shows what happens when the AI service doesn&apos;t answer: after 3 seconds you get a message, your
              questions and decision stay as they are, and &quot;Retry run&quot; tries again. It doesn&apos;t use a run.
            </InfoTip>
          </div>
          <UsageStrip runsLeft={b.runs_left} runsLimit={b.runs_limit} />
        </div>
        {running && (
          <p role="status" className="text-sm text-muted">
            Reading the brief and searching your project library. This can take up to a minute.
          </p>
        )}
        {runMessage && (
          <p role="alert" className="rounded-md border border-danger bg-surface px-3 py-2 text-sm font-medium text-danger">
            {runMessage}
          </p>
        )}
        {!runMessage && !running && b.run_status === "Timed out" && (
          <p className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
            The last run timed out. Your edits are saved. Click &quot;Retry run&quot; to try again.
          </p>
        )}
        {!runMessage && !running && b.run_status === "Failed" && (
          <p className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
            The last run couldn&apos;t finish. Your edits are saved. Click &quot;Retry run&quot; to try again.
          </p>
        )}
        {b.run_status === "Brief changed" && (
          <p className="rounded-md bg-warn-soft px-3 py-2 text-sm font-medium text-warn">
            Brief changed since the last run. Run again to refresh matches.
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Brief */}
        <section aria-labelledby="brief-heading" className="flex min-w-0 flex-col gap-5 rounded-lg border border-border bg-surface p-4 sm:p-6">
          <h2 id="brief-heading" className="text-lg font-semibold">
            Brief
          </h2>
          <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
            {b.brief_text}
          </p>
          <div>
            <h3 className="flex items-center gap-1 font-semibold">
              What they&apos;re asking for
              <InfoTip label="About the extracted requirements">
                The analysis splits the brief into the things the client asks for and tags each one with the past
                projects that already did it.
              </InfoTip>
            </h3>
            {a && a.requirements.length > 0 ? (
              <ul className="mt-2 flex flex-col gap-2">
                {a.requirements.map((r, i) => (
                  <li key={i} className="rounded-md border border-border p-3 text-sm">
                    <p dir="auto" className="break-words">{r.text}</p>
                    <p className="mt-1 text-xs text-muted">
                      {r.covered_by.length ? (
                        <>
                          Covered by{" "}
                          {r.covered_by.map((pid, j) => (
                            <span key={pid}>
                              {j > 0 && ", "}
                              <Link href={`/projects/${encodeURIComponent(pid)}?from=${encodeURIComponent(b.id)}`} className="font-mono text-accent hover:underline">
                                {pid}
                              </Link>
                            </span>
                          ))}
                        </>
                      ) : (
                        "Not covered by a past project"
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">
                {a ? "No requirements were found in this brief." : "Run the analysis to list what the client is asking for."}
              </p>
            )}
          </div>
        </section>

        {/* Evidence */}
        <Evidence analysis={a} briefId={b.id} runStatus={b.run_status} />

        {/* Open questions */}
        <QuestionList brief={b} onChange={setBrief} />

        {/* Decision */}
        <section aria-labelledby="decision-heading" className="flex min-w-0 flex-col gap-4 self-start rounded-lg border border-border bg-surface p-4 sm:p-6">
          <h2 id="decision-heading" className="flex items-center gap-2 text-lg font-semibold">
            Decision <Chip label={b.decision} />
          </h2>
          <p className="text-sm text-muted">
            Decide whether to pursue this inquiry. Imports and new runs never change your decision.
          </p>
          <div className="flex flex-wrap gap-3">
            {b.decision !== "Follow up" && (
              <button type="button" disabled={decisionPending} onClick={() => void decide("Follow up")} className={btn.primary}>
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
            <p className="rounded-md bg-accent-soft px-3 py-2 text-sm">Nothing is sent to the client. Contact them yourself.</p>
          )}
        </section>
      </div>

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
  keyword:
    "No AI was used. The same two tools searched your library by keywords, and the questions come from fixed rules.",
  ai: "Claude read the brief and searched this workspace's project library with two tools. Only projects it opened are kept as matches.",
};

function Evidence({ analysis: a, briefId, runStatus }: { analysis: Analysis | null; briefId: string; runStatus: string }) {
  const dropped = a?.dropped_ids ?? [];
  return (
    <section aria-labelledby="evidence-heading" className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="evidence-heading" className="flex items-center gap-1 text-lg font-semibold">
          Evidence
          <InfoTip label="About the evidence">
            Past projects from your library that match this brief, at most 3. Every match links to its source record,
            so you can check it before you quote.
          </InfoTip>
        </h2>
        {a && (
          <span className="inline-flex items-center gap-1">
            <span className="rounded-sm border border-border bg-ground px-2 py-0.5 text-xs font-medium text-muted">{a.label}</span>
            <InfoTip label={`About "${a.label}"`}>{LABEL_HELP[a.mode]}</InfoTip>
          </span>
        )}
      </div>

      {!a && (
        <p className="text-sm text-muted">
          {runStatus === "Timed out" || runStatus === "Failed"
            ? "No evidence yet. Click \"Retry run\" to search your project library."
            : "Not analysed yet. Click \"Run analysis\" to search your project library for matching past projects."}
        </p>
      )}

      {a && a.matches.length === 0 && (
        <div className="rounded-md border border-border bg-ground p-4">
          <p className="font-medium">No past project fits this brief.</p>
          {a.no_match_note && <p dir="auto" className="mt-1 text-sm text-muted">{a.no_match_note}</p>}
        </div>
      )}

      {a && a.matches.length > 0 && (
        <ol className="flex flex-col gap-3">
          {a.matches.map((m) => (
            <li key={m.project_id} className="rounded-md border border-border p-4">
              <p className="font-mono text-xs text-muted">{m.project_id}</p>
              <p dir="auto" className="mt-0.5 font-medium break-words">
                {m.deleted ? "Source record deleted" : m.title}
              </p>
              <p className="mt-2 text-xs font-medium uppercase tracking-wide text-muted">Why it matches</p>
              <p dir="auto" className="mt-0.5 text-sm break-words">{m.why}</p>
              {m.deleted ? (
                <p className="mt-2 text-sm text-muted">This project was deleted from the library.</p>
              ) : (
                <Link
                  href={`/projects/${encodeURIComponent(m.project_id)}?from=${encodeURIComponent(briefId)}`}
                  className="mt-2 inline-flex min-h-8 items-center text-sm font-medium text-accent hover:underline"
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

      {a && (
        <details className="rounded-md border border-border p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            How these were found <span className="font-normal text-muted">({plural(a.tool_calls.length, "tool call")})</span>
          </summary>
          <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5">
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
        </details>
      )}
    </section>
  );
}

function BriefSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading brief" className="flex animate-pulse flex-col gap-6">
      <div className="h-4 w-32 rounded-sm bg-border" />
      <div className="h-9 w-3/4 max-w-xl rounded-md bg-border" />
      <div className="h-16 rounded-lg bg-border" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-80 rounded-lg bg-border" />
        <div className="h-80 rounded-lg bg-border" />
      </div>
    </div>
  );
}
