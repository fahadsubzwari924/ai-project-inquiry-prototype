"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { QUESTION_ORIGIN, type BriefDetail, type Question } from "@/lib/types";
import { useToast } from "@/components/toast";
import { InfoTip, btn, field } from "@/components/ui";

type Editing = { kind: "add" } | { kind: "edit"; qid: number } | null;

function check(text: string): string {
  const t = text.trim();
  if (!t) return "Question can't be empty";
  if (t.length > 300) return "Questions can be up to 300 characters";
  return "";
}

export function QuestionList({ brief, onChange }: { brief: BriefDetail; onChange: (b: BriefDetail) => void }) {
  const toast = useToast();
  const [editing, setEditing] = useState<Editing>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const base = `/briefs/${encodeURIComponent(brief.id)}/questions`;

  async function remove(q: Question, position: number) {
    setBusyId(q.id);
    const res = await api<BriefDetail>(`${base}/${q.id}`, { method: "DELETE", fallback: "Couldn't delete the question. Please try again." });
    setBusyId(null);
    if (!res.ok) {
      toast(res.message);
      return;
    }
    onChange(res.data);
    toast("Question deleted.", {
      label: "Undo",
      run: async () => {
        const back = await api<BriefDetail>(base, {
          method: "POST",
          body: JSON.stringify({ text: q.text, reason: q.reason, origin: q.origin, position }),
          fallback: "Couldn't bring the question back. Please try again.",
        });
        if (back.ok) onChange(back.data);
        else toast(back.message);
      },
    });
  }

  return (
    <section aria-labelledby="questions-heading" className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="questions-heading" className="flex items-center gap-1 text-lg font-semibold">
          Open questions <span className="font-normal text-muted">({brief.questions.length})</span>
          <InfoTip label="About open questions">
            What to ask the client before you quote, each with the reason it came up. Edit or add your own; they stay
            when the analysis runs again. Nothing is sent to the client.
          </InfoTip>
        </h2>
        {editing?.kind !== "add" && (
          <button type="button" onClick={() => setEditing({ kind: "add" })} className={btn.secondary}>
            Add question
          </button>
        )}
      </div>

      {editing?.kind === "add" && (
        <QuestionEditor
          initial=""
          path={base}
          method="POST"
          onDone={(b) => {
            onChange(b);
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      )}

      {brief.questions.length === 0 && editing?.kind !== "add" && (
        <p className="text-sm text-muted">No open questions yet. Run the analysis, or add your own.</p>
      )}

      <ul className="flex flex-col gap-3">
        {brief.questions.map((q, i) =>
          editing?.kind === "edit" && editing.qid === q.id ? (
            <li key={q.id}>
              <QuestionEditor
                initial={q.text}
                path={`${base}/${q.id}`}
                method="PATCH"
                onDone={(b) => {
                  onChange(b);
                  setEditing(null);
                }}
                onCancel={() => setEditing(null)}
              />
            </li>
          ) : (
            <li key={q.id} className="rounded-md border border-border p-3">
              <p dir="auto" className="font-medium break-words">{q.text}</p>
              {q.reason && (
                <p dir="auto" className="mt-1 text-sm break-words text-muted">
                  Why: {q.reason}
                </p>
              )}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`rounded-sm px-2 py-0.5 text-xs font-medium ${q.origin === "ai" ? "bg-ground text-muted" : "bg-accent-soft text-accent"}`}
                >
                  {QUESTION_ORIGIN[q.origin]}
                </span>
                <span className="flex gap-1">
                  <button type="button" disabled={busyId === q.id} onClick={() => setEditing({ kind: "edit", qid: q.id })} className={btn.quiet}>
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={busyId === q.id}
                    onClick={() => void remove(q, i)}
                    className={`${btn.quiet} text-danger hover:bg-ground`}
                  >
                    {busyId === q.id ? "Deleting..." : "Delete"}
                  </button>
                </span>
              </div>
            </li>
          ),
        )}
      </ul>
      <p className="text-xs text-muted">Your questions are kept when the analysis runs again.</p>
    </section>
  );
}

function QuestionEditor({
  initial,
  path,
  method,
  onDone,
  onCancel,
}: {
  initial: string;
  path: string;
  method: "POST" | "PATCH";
  onDone: (b: BriefDetail) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  async function save() {
    if (busy.current) return;
    const value = ref.current?.value ?? text;
    const problem = check(value);
    setError(problem);
    if (problem) {
      ref.current?.focus();
      return;
    }
    busy.current = true;
    setPending(true);
    const res = await api<BriefDetail>(path, {
      method,
      body: JSON.stringify({ text: value }),
      fallback: "Couldn't save the question. Please try again.",
    });
    busy.current = false;
    setPending(false);
    if (res.ok) onDone(res.data);
    else setError(res.message);
  }

  const id = method === "POST" ? "new-question" : `edit-${path.split("/").pop()}`;
  const length = text.trim().length;

  return (
    <div className="rounded-md border border-accent p-3">
      <label htmlFor={id} className="text-sm font-medium">
        {method === "POST" ? "New question" : "Edit question"}
      </label>
      <textarea
        ref={ref}
        id={id}
        dir="auto"
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
        }}
        aria-invalid={!!error}
        aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
        className={`${field} mt-1`}
        placeholder="Which payment provider do you use today?"
      />
      <p id={`${id}-help`} className={`mt-1 text-xs ${length > 300 ? "font-medium text-danger" : "text-muted"}`}>
        {length} of 300 characters
      </p>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => void save()} disabled={pending} className={btn.primary}>
          {pending ? "Saving..." : "Save question"}
        </button>
        <button type="button" onClick={onCancel} disabled={pending} className={btn.secondary}>
          Cancel
        </button>
      </div>
    </div>
  );
}
