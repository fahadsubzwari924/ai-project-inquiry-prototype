"use client";

import { useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import type { Project } from "@/lib/types";
import { FieldError, InfoTip, btn, field } from "@/components/ui";

type Values = {
  title: string;
  client_type: string;
  finished_on: string;
  summary: string;
  capabilities: string;
  integrations: string;
  lesson: string;
};
type Errors = Partial<Record<keyof Values, string>>;

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function tagsError(value: string, label: string): string | undefined {
  const tags = value.split(",").map((t) => t.trim()).filter(Boolean);
  if (tags.length > 20 || tags.some((t) => t.length > 40)) return `Up to 20 ${label}, each up to 40 characters.`;
  return undefined;
}

function validate(v: Values): Errors {
  const e: Errors = {};
  if (!v.title.trim()) e.title = "Title is required";
  else if (v.title.trim().length > 200) e.title = "Titles can be up to 200 characters.";
  if (v.client_type.trim().length > 120) e.client_type = "Client type can be up to 120 characters.";
  const d = v.finished_on.trim();
  if (d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) e.finished_on = "Use the format YYYY-MM-DD, for example 2025-06-30.";
    else if (d > todayUtc()) e.finished_on = "Finished on can't be in the future.";
  }
  if (!v.summary.trim()) e.summary = "Summary is required";
  else if (v.summary.trim().length > 2000) e.summary = "Summaries can be up to 2,000 characters.";
  e.capabilities = tagsError(v.capabilities, "capabilities");
  e.integrations = tagsError(v.integrations, "integrations");
  if (v.lesson.trim().length > 300) e.lesson = "Lessons can be up to 300 characters.";
  for (const k of Object.keys(e) as (keyof Values)[]) if (!e[k]) delete e[k];
  return e;
}

export function ProjectForm({
  project,
  onSaved,
  onCancel,
}: {
  project?: Project;
  onSaved: (p: Project) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<Values>({
    title: project?.title ?? "",
    client_type: project?.client_type ?? "",
    finished_on: project?.finished_on ?? "",
    summary: project?.summary ?? "",
    capabilities: project?.capabilities.join(", ") ?? "",
    integrations: project?.integrations.join(", ") ?? "",
    lesson: project?.lesson ?? "",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  const set = (k: keyof Values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: e.target.value }));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current) return;
    const form = e.currentTarget;
    const live = Object.fromEntries(
      (Object.keys(values) as (keyof Values)[]).map((k) => [k, (form.elements.namedItem(k) as HTMLInputElement | null)?.value ?? values[k]]),
    ) as Values;
    setValues(live);
    const found = validate(live);
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length) {
      (form.elements.namedItem(Object.keys(found)[0]) as HTMLElement | null)?.focus();
      return;
    }
    busy.current = true;
    setPending(true);
    const res = await api<Project>(project ? `/projects/${encodeURIComponent(project.id)}` : "/projects", {
      method: project ? "PUT" : "POST",
      body: JSON.stringify({ ...live, finished_on: live.finished_on.trim() || null }),
      fallback: "Couldn't save the project. Please try again.",
    });
    busy.current = false;
    setPending(false);
    if (!res.ok) {
      setErrors(res.errors as Errors);
      setFormError(res.message);
      return;
    }
    onSaved(res.data);
  }

  const input = (k: keyof Values, label: string, opts: { required?: boolean; placeholder?: string; type?: string; help?: string } = {}) => (
    <div>
      <label htmlFor={k} className="text-sm font-medium">
        {label} <span className="text-muted">({opts.required ? "required" : "optional"})</span>
      </label>
      <input
        id={k}
        name={k}
        type={opts.type ?? "text"}
        dir={opts.type ? undefined : "auto"}
        max={opts.type === "date" ? todayUtc() : undefined}
        value={values[k]}
        onChange={set(k)}
        placeholder={opts.placeholder}
        aria-invalid={!!errors[k]}
        aria-describedby={[opts.help ? `${k}-help` : "", errors[k] ? `${k}-error` : ""].filter(Boolean).join(" ") || undefined}
        className={`${field} mt-1 h-10`}
      />
      {opts.help && (
        <p id={`${k}-help`} className="mt-1 text-xs text-muted">
          {opts.help}
        </p>
      )}
      <FieldError id={`${k}-error`} message={errors[k]} />
    </div>
  );

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-4 sm:p-6">
      {input("title", "Title", { required: true, placeholder: "Ticket check-in app for a music festival" })}
      <div className="grid gap-5 sm:grid-cols-2">
        {input("client_type", "Client type", { placeholder: "Event organiser" })}
        {input("finished_on", "Finished on", { type: "date", help: "Not in the future." })}
      </div>
      <div>
        <div className="flex items-center gap-1">
          <label htmlFor="summary" className="text-sm font-medium">
            Summary <span className="text-muted">(required)</span>
          </label>
          <InfoTip label="What to write in the summary">
            Two or three plain sentences on what was built and what it did for the client. The search reads this text,
            so name the features and systems involved.
          </InfoTip>
        </div>
        <textarea
          id="summary"
          name="summary"
          dir="auto"
          rows={5}
          value={values.summary}
          onChange={set("summary")}
          aria-invalid={!!errors.summary}
          aria-describedby={`summary-count${errors.summary ? " summary-error" : ""}`}
          className={`${field} mt-1 leading-relaxed`}
          placeholder="Built a ticket scanning and check-in app for festival gates, with offline mode for weak signal."
        />
        <p id="summary-count" className="mt-1 text-xs text-muted">
          {values.summary.trim().length.toLocaleString("en-US")} of 2,000 characters
        </p>
        <FieldError id="summary-error" message={errors.summary} />
      </div>
      {input("capabilities", "Capabilities", {
        placeholder: "ticket scanning, check-in, offline mode",
        help: "Separate with commas. Up to 20, each up to 40 characters.",
      })}
      {input("integrations", "Integrations", {
        placeholder: "Stripe, Google Calendar",
        help: "Separate with commas. Up to 20, each up to 40 characters.",
      })}
      {input("lesson", "Lesson learned", { placeholder: "Test scanning on the cheapest phone at the gate." })}
      {formError && !Object.keys(errors).length && (
        <p role="alert" className="text-sm font-medium text-danger">
          {formError}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={btn.primary}>
          {pending ? "Saving..." : "Save project"}
        </button>
        <button type="button" onClick={onCancel} disabled={pending} className={btn.secondary}>
          Cancel
        </button>
      </div>
    </form>
  );
}
