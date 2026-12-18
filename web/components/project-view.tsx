"use client";

import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Project } from "@/lib/types";
import { ProjectForm } from "@/components/project-form";
import { useToast } from "@/components/toast";
import { ConfirmPanel, ErrorBox, btn, useFocusHeading } from "@/components/ui";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "notfound" }
  | { kind: "ready"; project: Project };

function BackLinks({ from }: { from: string | null }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium">
      {from && (
        <Link href={`/briefs/${encodeURIComponent(from)}`} className="text-accent hover:underline">
          Back to {from}
        </Link>
      )}
      <Link href="/projects" className="text-accent hover:underline">
        Project library
      </Link>
    </div>
  );
}

export function ProjectView({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [editing, setEditing] = useState(false);
  const [from, setFrom] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<"closed" | "open" | "pending">("closed");
  const [deleteError, setDeleteError] = useState("");
  const heading = useFocusHeading(state.kind === "ready" && !editing);
  const path = `/projects/${encodeURIComponent(id)}`;

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    const res = await api<Project>(path, { fallback: "Couldn't load this project. Please try again." });
    if (res.ok) setState({ kind: "ready", project: res.data });
    else if (res.status === 404) setState({ kind: "notfound" });
    else setState({ kind: "error", message: res.message });
  }, [path]);

  useEffect(() => {
    // "Back to INQ-2041" comes from ?from= on the evidence link.
    const f = new URLSearchParams(window.location.search).get("from");
    setFrom(f && /^[\w-]{1,40}$/.test(f) ? f : null);
    void load();
  }, [load]);

  async function remove() {
    setDeleting("pending");
    setDeleteError("");
    const res = await api(path, { method: "DELETE", fallback: "Couldn't delete this project. Please try again." });
    if (!res.ok) {
      setDeleting("open");
      setDeleteError(res.message);
      return;
    }
    toast(`Project ${id} deleted.`);
    router.push("/projects");
  }

  if (state.kind === "notfound") notFound();
  if (state.kind === "loading")
    return (
      <div aria-busy="true" aria-label="Loading project" className="flex animate-pulse flex-col gap-4">
        <div className="h-4 w-40 rounded-sm bg-border" />
        <div className="h-9 w-2/3 rounded-md bg-border" />
        <div className="h-64 rounded-lg bg-border" />
      </div>
    );
  if (state.kind === "error")
    return (
      <div className="flex flex-col gap-4">
        <BackLinks from={from} />
        <ErrorBox message={state.message} onRetry={() => void load()} />
      </div>
    );

  const p = state.project;

  if (editing)
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <div>
          <BackLinks from={from} />
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            Edit <span className="font-mono">{p.id}</span>
          </h1>
          <p className="mt-2 text-muted">Changes apply to the next analysis run. Existing matches keep their link to this record.</p>
        </div>
        <ProjectForm
          project={p}
          onSaved={(saved) => {
            setState({ kind: "ready", project: saved });
            setEditing(false);
            toast(`Project ${saved.id} saved.`);
          }}
          onCancel={() => setEditing(false)}
        />
      </div>
    );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-3">
        <BackLinks from={from} />
        <h1 ref={heading} tabIndex={-1} dir="auto" className="text-2xl font-semibold tracking-tight break-words outline-none sm:text-3xl">
          <span className="font-mono text-xl text-muted sm:text-2xl">{p.id}</span> {p.title}
        </h1>
        <p dir="auto" className="text-sm text-muted">
          {p.client_type || "Client type not stated"} · {p.finished_on ? `Finished on ${p.finished_on}` : "Finish date not stated"}
        </p>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => setEditing(true)} className={btn.secondary}>
            Edit
          </button>
          <button
            type="button"
            onClick={() => setDeleting("open")}
            className="inline-flex min-h-10 items-center rounded-md px-3 text-sm font-medium text-danger hover:bg-surface"
          >
            Delete project
          </button>
        </div>
      </div>

      <section className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-4 sm:p-6">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Summary</h2>
          <p dir="auto" className="mt-1 whitespace-pre-wrap break-words leading-relaxed">{p.summary}</p>
        </div>
        <TagList label="Capabilities" tags={p.capabilities} />
        <TagList label="Integrations" tags={p.integrations} />
        {p.lesson && (
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Lesson learned</h2>
            <p dir="auto" className="mt-1 break-words">{p.lesson}</p>
          </div>
        )}
      </section>

      {deleting !== "closed" && (
        <ConfirmPanel
          title={`Delete ${p.id}?`}
          confirmLabel="Delete project"
          pendingLabel="Deleting..."
          pending={deleting === "pending"}
          error={deleteError}
          onConfirm={() => void remove()}
          onCancel={() => {
            setDeleting("closed");
            setDeleteError("");
          }}
        >
          This removes the record from this workspace&apos;s library. Briefs that matched it will show &quot;Source record
          deleted&quot; on that card. It can&apos;t be undone.
        </ConfirmPanel>
      )}
    </div>
  );
}

function TagList({ label, tags }: { label: string; tags: string[] }) {
  return (
    <div>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{label}</h2>
      {tags.length ? (
        <ul className="mt-2 flex flex-wrap gap-2">
          {tags.map((t) => (
            <li key={t} dir="auto" className="max-w-full rounded-sm border border-border bg-ground px-2 py-0.5 text-sm break-words">
              {t}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-muted">None listed.</p>
      )}
    </div>
  );
}
