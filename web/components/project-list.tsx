"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { plural, type ProjectList as List } from "@/lib/types";
import { ErrorBox, InfoTip, btn, useFocusHeading } from "@/components/ui";

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: List };

export function ProjectList() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const heading = useFocusHeading(state.kind === "ready");

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    const res = await api<List>("/projects", { fallback: "Couldn't load the project library. Please try again." });
    setState(res.ok ? { kind: "ready", data: res.data } : { kind: "error", message: res.message });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const projects = state.kind === "ready" ? state.data.projects : [];
  const full = state.kind === "ready" && projects.length >= state.data.limit;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h1 ref={heading} tabIndex={-1} className="flex items-center gap-1 text-2xl font-semibold tracking-tight outline-none sm:text-3xl">
            Project library
          </h1>
          <p className="mt-2 text-muted">
            Your past projects. The analysis searches these records and links every match back here. Add or edit a
            record and the next run uses it.
          </p>
        </div>
        {full ? (
          <p className="max-w-xs text-sm text-muted">The library holds up to 50 projects in this demo. Delete some or reset the demo.</p>
        ) : (
          <Link href="/projects/new" className={`${btn.primary} min-h-11 shrink-0 px-5`}>
            Add project
          </Link>
        )}
      </section>

      <section aria-labelledby="projects-heading" className="rounded-lg border border-border bg-surface">
        <div className="flex items-center gap-1 border-b border-border p-4 sm:px-6">
          <h2 id="projects-heading" className="text-lg font-semibold">
            {state.kind === "ready" ? plural(projects.length, "project") : "Projects"}
          </h2>
          <InfoTip label="How the library is used">
            The AI agent has two tools: one searches the title, summary, capabilities and integrations of these
            records; the other opens one record. A match is only shown if the agent opened that record in the same
            run.
          </InfoTip>
        </div>

        {state.kind === "loading" && (
          <ul aria-busy="true" aria-label="Loading projects" className="divide-y divide-border">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="flex animate-pulse items-center gap-4 p-4 sm:px-6">
                <div className="h-4 w-16 rounded-sm bg-border" />
                <div className="h-4 flex-1 rounded-sm bg-border" />
              </li>
            ))}
          </ul>
        )}

        {state.kind === "error" && (
          <div className="p-4 sm:p-6">
            <ErrorBox message={state.message} onRetry={() => void load()} />
          </div>
        )}

        {state.kind === "ready" && projects.length === 0 && (
          <div className="flex flex-col items-start gap-3 p-6">
            <p className="font-medium">The project library is empty.</p>
            <p className="text-sm text-muted">Add a past project so the analysis has something to match, or reset the demo to get the 12 samples back.</p>
            <Link href="/projects/new" className={btn.primary}>
              Add project
            </Link>
          </div>
        )}

        {state.kind === "ready" && projects.length > 0 && (
          <ul className="divide-y divide-border">
            {projects.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/projects/${encodeURIComponent(p.id)}`}
                  className="grid gap-1 p-4 hover:bg-ground sm:grid-cols-[5.5rem_minmax(0,1fr)_7rem] sm:items-start sm:gap-4 sm:px-6"
                >
                  <span className="font-mono text-xs text-muted sm:pt-1">{p.id}</span>
                  <span className="min-w-0">
                    <span dir="auto" className="block font-medium break-words text-text">{p.title}</span>
                    <span dir="auto" className="block text-sm break-words text-muted">
                      {p.client_type || "Client type not stated"}
                      {p.capabilities.length > 0 && ` · ${p.capabilities.slice(0, 4).join(", ")}`}
                    </span>
                  </span>
                  <span className="text-sm text-muted sm:pt-0.5 sm:text-right">{p.finished_on ?? "No date"}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
