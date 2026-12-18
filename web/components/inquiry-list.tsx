"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { plural, type BriefList, type BriefSummary } from "@/lib/types";
import { Chip, ErrorBox, InfoTip, UsageStrip, btn, useFocusHeading } from "@/components/ui";

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: BriefList };

function matchText(b: BriefSummary): string {
  if (b.run_status === "Not analysed") return "Not run yet";
  return plural(b.match_count, "match", "matches");
}

export function InquiryList() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [query, setQuery] = useState("");
  const heading = useFocusHeading(state.kind === "ready");

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    const res = await api<BriefList>("/briefs", { fallback: "Couldn't load inquiries. Please try again." });
    setState(res.ok ? { kind: "ready", data: res.data } : { kind: "error", message: res.message });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const all = state.kind === "ready" ? state.data.briefs : [];
  const term = query.trim().toLowerCase();
  const shown = term
    ? all.filter((b) => `${b.id} ${b.title} ${b.client_type} ${b.chip}`.toLowerCase().includes(term))
    : all;
  const count = (chip: string) => all.filter((b) => b.chip === chip).length;
  const extra = [
    ["Brief changed", "brief changed", "briefs changed"],
    ["Run failed", "run failed", "runs failed"],
  ] as const;
  const summary = [
    `${count("Ready to review")} ready to review`,
    `${count("No match")} no match`,
    `${count("Run timed out")} run timed out`,
    `${count("Not analysed")} not analysed`,
    ...extra.filter(([c]) => count(c) > 0).map(([c, one, many]) => plural(count(c), one, many)),
  ].join(" · ");
  const next = all.find((b) => b.chip === "Ready to review");

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h1 ref={heading} tabIndex={-1} className="text-3xl font-semibold tracking-tight outline-none sm:text-4xl">
            Which inquiries are worth a quote?
          </h1>
          <p className="mt-3 text-base text-muted">
            Open a brief to see which of your past projects match it, with a link to each source record, and what to
            ask the client before you quote.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">
          {next ? (
            <Link href={`/briefs/${encodeURIComponent(next.id)}`} className={`${btn.primary} min-h-11 px-5`}>
              Review next brief
            </Link>
          ) : (
            <span className={`${btn.primary} min-h-11 px-5 opacity-60`} aria-disabled="true" title="No brief is ready to review">
              Review next brief
            </span>
          )}
          <Link href="/briefs/new" className={`${btn.secondary} min-h-11`}>
            Add brief
          </Link>
        </div>
      </section>

      <UsageStrip runsLeft={state.kind === "ready" ? state.data.runs_left : null} runsLimit={state.kind === "ready" ? state.data.runs_limit : 10} />

      <section aria-labelledby="inquiries-heading" className="rounded-lg border border-border bg-surface">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0">
            <h2 id="inquiries-heading" className="flex items-center gap-1 text-lg font-semibold">
              {state.kind === "ready" ? plural(all.length, "inquiry", "inquiries") : "Inquiries"}
              <InfoTip label="What the statuses mean">
                <span className="block"><b className="font-medium">Ready to review</b>: the analysis found past projects that match.</span>
                <span className="mt-1 block"><b className="font-medium">No match</b>: no past project fits; the brief says why.</span>
                <span className="mt-1 block"><b className="font-medium">Run timed out</b>: the AI didn&apos;t answer in time. Open it and click &quot;Retry run&quot;.</span>
                <span className="mt-1 block"><b className="font-medium">Not analysed</b>: open it and click &quot;Run analysis&quot;.</span>
                <span className="mt-1 block"><b className="font-medium">Follow up</b> and <b className="font-medium">Passed</b> are your decisions. They win over the run status.</span>
              </InfoTip>
            </h2>
            {state.kind === "ready" && <p className="mt-1 text-sm text-muted">{summary}</p>}
          </div>
          <label className="w-full sm:w-72">
            <span className="sr-only">Search inquiries</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search inquiries"
              className={`${field} h-10`}
            />
          </label>
        </div>

        {state.kind === "loading" && (
          <ul aria-busy="true" aria-label="Loading inquiries" className="divide-y divide-border">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="flex animate-pulse items-center gap-4 p-4 sm:px-6">
                <div className="h-4 w-20 rounded-sm bg-border" />
                <div className="h-4 flex-1 rounded-sm bg-border" />
                <div className="h-4 w-24 rounded-sm bg-border" />
              </li>
            ))}
          </ul>
        )}

        {state.kind === "error" && (
          <div className="p-4 sm:p-6">
            <ErrorBox message={state.message} onRetry={() => void load()} />
          </div>
        )}

        {state.kind === "ready" && all.length === 0 && (
          <div className="flex flex-col items-start gap-3 p-6">
            <p className="font-medium">There are no inquiries in this workspace.</p>
            <p className="text-sm text-muted">Add a brief, import a CSV, or reset the demo to get the sample set back.</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/briefs/new" className={btn.primary}>Add brief</Link>
              <Link href="/import" className={btn.secondary}>Import CSV</Link>
            </div>
          </div>
        )}

        {state.kind === "ready" && all.length > 0 && shown.length === 0 && (
          <div className="flex flex-col items-start gap-3 p-6">
            <p dir="auto" className="font-medium break-words">
              No inquiries match &quot;{query.trim()}&quot;. Clear the search to see all.
            </p>
            <button type="button" onClick={() => setQuery("")} className={btn.secondary}>
              Clear search
            </button>
          </div>
        )}

        {state.kind === "ready" && shown.length > 0 && (
          <ul className="divide-y divide-border">
            {shown.map((b) => (
              <li key={b.id}>
                <Link
                  href={`/briefs/${encodeURIComponent(b.id)}`}
                  className="grid gap-1 p-4 hover:bg-ground sm:grid-cols-[6.5rem_minmax(0,1fr)_7.5rem_8rem] sm:items-center sm:gap-4 sm:px-6"
                >
                  <span className="font-mono text-xs text-muted">{b.id}</span>
                  <span className="min-w-0">
                    <span dir="auto" className="block font-medium break-words text-text">{b.title}</span>
                    <span dir="auto" className="block text-sm break-words text-muted">
                      {b.client_type || "Client type not stated"} · Received {b.received_at}
                    </span>
                  </span>
                  <span className="text-sm text-muted sm:text-right">{matchText(b)}</span>
                  <span className="sm:justify-self-end">
                    <Chip label={b.chip} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <details className="rounded-lg border border-border bg-surface p-4 text-sm sm:px-6">
        <summary className="cursor-pointer font-medium">What&apos;s real in this demo</summary>
        <dl className="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <dt className="font-medium">Real</dt>
            <dd className="mt-1 text-muted">
              FastAPI + PostgreSQL backend, the AI agent with its two tools, CSV and API import with ID matching, your
              own briefs and library records, private workspace, permanent reset.
            </dd>
          </div>
          <div>
            <dt className="font-medium">Sample</dt>
            <dd className="mt-1 text-muted">
              10 anonymized briefs and 12 past projects to start from; sample briefs show stored sample output until you
              run them again.
            </dd>
          </div>
          <div>
            <dt className="font-medium">Not in this demo</dt>
            <dd className="mt-1 text-muted">Login, your real inquiry source, automated tests, the library update guide.</dd>
          </div>
        </dl>
      </details>
    </div>
  );
}

const field = "w-full rounded-md border border-border bg-surface px-3 text-sm text-text placeholder:text-muted";
