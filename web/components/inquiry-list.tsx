"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { plural, type BriefList, type BriefSummary } from "@/lib/types";
import { ExplainerVideo } from "@/components/explainer-video";
import { OwnDataPanel } from "@/components/own-data-guide";
import { Caret, Chip, Disclosure, ErrorBox, RunsChip, btn, card, field, useFocusHeading } from "@/components/ui";

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: BriefList };

// The workflow, drawn as boxes joined by arrows (left to right on wide screens, top to bottom on phones).
const FLOW = [
  { title: "Brief arrives", text: "From a CSV, the API, or pasted in." },
  { title: "AI reads it", text: "Lists what the client is asking for." },
  { title: "Past projects found", text: "Searches your library and links each record." },
  { title: "Questions to ask", text: "Anything unclear, with the reason." },
  { title: "Your decision", text: "Follow up or pass. Nothing is sent." },
];

function FlowArrow() {
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center text-accent lg:px-1">
      <svg viewBox="0 0 24 24" className="size-6 rotate-90 lg:rotate-0" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 12h15" strokeLinecap="round" />
        <path d="M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function FlowDiagram() {
  return (
    <ol aria-label="How BriefDesk works" className="flex flex-col items-stretch gap-1 lg:flex-row lg:items-stretch">
      {FLOW.map((s, i) => (
        <li key={s.title} className="contents">
          {i > 0 && <FlowArrow />}
          <span
            className={`flex flex-1 items-start gap-3 rounded-md border p-4 lg:flex-col lg:gap-2 ${
              i === 1 ? "border-accent bg-accent-soft" : "border-border bg-surface"
            }`}
          >
            <span
              aria-hidden
              className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${
                i === 1 ? "bg-accent text-accent-contrast" : "bg-subtle text-accent"
              }`}
            >
              {i + 1}
            </span>
            <span>
              <span className="block font-medium leading-snug">{s.title}</span>
              <span className="mt-1 block text-sm text-muted">{s.text}</span>
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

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
  const shown = term ? all.filter((b) => `${b.id} ${b.title} ${b.client_type} ${b.chip}`.toLowerCase().includes(term)) : all;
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
  const sample = all.find((b) => b.chip === "Ready to review") ?? all[0];

  return (
    <div className="flex flex-col gap-10">
      {/* Start: what this is, what you'll see, what to try */}
      <section className={`${card} overflow-hidden`}>
        <div className="flex flex-col gap-8 p-6 sm:p-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-2xl">
              <h1 ref={heading} tabIndex={-1} className="text-3xl font-semibold tracking-tight sm:text-5xl sm:leading-[1.1]">
                Which inquiries are worth a quote?
              </h1>
              <p className="mt-4 text-lg text-muted">
                BriefDesk reads a project inquiry, finds your past projects that match it and lists what to ask the
                client before you quote.
              </p>
              <div className="mt-3">
                <ExplainerVideo />
              </div>
            </div>
            <div className="shrink-0">
              <RunsChip runsLeft={state.kind === "ready" ? state.data.runs_left : null} runsLimit={state.kind === "ready" ? state.data.runs_limit : 10} />
            </div>
          </div>

          <OwnDataPanel />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-muted">Or explore the sample inquiries below.</p>
            {sample && (
              <Link href={`/briefs/${encodeURIComponent(sample.id)}`} className={`${btn.secondary} shrink-0`}>
                Review next brief
                <Caret />
              </Link>
            )}
          </div>
        </div>

        <div className="border-t border-border bg-subtle px-6 py-6 sm:px-10">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">How it works</h2>
          <div className="mt-3">
            <FlowDiagram />
          </div>
        </div>
      </section>

      {/* The inquiry list */}
      <section aria-labelledby="inquiries-heading" className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="inquiries-heading" className="text-xl font-semibold">
              New inquiries to decide
            </h2>
            {state.kind === "ready" && (
              <p className="mt-1 text-sm text-muted">
                <span className="font-medium text-text">{plural(all.length, "inquiry", "inquiries")}</span> · {summary}
              </p>
            )}
          </div>
          <label className="w-full sm:w-72">
            <span className="sr-only">Search inquiries</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search inquiries" className={field} />
          </label>
        </div>

        <div className={card}>
          {state.kind === "loading" && (
            <ul aria-busy="true" aria-label="Loading inquiries" className="divide-y divide-border">
              {Array.from({ length: 6 }, (_, i) => (
                <li key={i} className="flex animate-pulse items-center gap-4 p-5">
                  <div className="h-4 flex-1 rounded-sm bg-subtle" />
                  <div className="h-6 w-24 rounded-full bg-subtle" />
                </li>
              ))}
            </ul>
          )}

          {state.kind === "error" && (
            <div className="p-5">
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
                    className="group flex items-center gap-4 px-5 py-4 transition first:rounded-t-lg last:rounded-b-lg hover:bg-subtle"
                  >
                    <span className="min-w-0 flex-1">
                      <span dir="auto" className="block font-medium break-words text-text group-hover:text-accent">
                        {b.title}
                      </span>
                      <span dir="auto" className="mt-0.5 block text-sm break-words text-muted">
                        <span className="font-mono text-xs">{b.id}</span> · {b.client_type || "Client type not stated"} · {b.received_at} ·{" "}
                        {matchText(b)}
                      </span>
                    </span>
                    <Chip label={b.chip} />
                    <Caret className="hidden text-muted sm:block" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/briefs/new" className={btn.quiet}>
            Add brief
          </Link>
        </div>
      </section>

      <Disclosure summary="What's real in this demo">
        <dl className="grid gap-4 sm:grid-cols-3">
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
      </Disclosure>
    </div>
  );
}
