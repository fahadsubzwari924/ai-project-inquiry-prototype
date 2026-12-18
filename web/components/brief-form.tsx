"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import type { BriefDetail } from "@/lib/types";
import { useToast } from "@/components/toast";
import { FieldError, InfoTip, btn, field, useFocusHeading } from "@/components/ui";

type Values = { title: string; client_type: string; budget: string; brief: string };
type Errors = Partial<Record<keyof Values, string>>;

function validate(v: Values): Errors {
  const e: Errors = {};
  if (!v.title.trim()) e.title = "Title is required";
  else if (v.title.trim().length > 200) e.title = "Titles can be up to 200 characters.";
  if (v.client_type.trim().length > 120) e.client_type = "Client type can be up to 120 characters.";
  if (v.budget.trim().length > 60) e.budget = "Budget can be up to 60 characters.";
  if (!v.brief.trim()) e.brief = "Brief is required";
  else if (v.brief.trim().length > 6000) e.brief = "Briefs can be up to 6,000 characters.";
  return e;
}

export function BriefForm() {
  const router = useRouter();
  const toast = useToast();
  const heading = useFocusHeading(true);
  const [values, setValues] = useState<Values>({ title: "", client_type: "", budget: "", brief: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  const set = (k: keyof Values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: e.target.value }));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current) return;
    // Read the live DOM values too, so text set by a script or autofill is never missed.
    const form = e.currentTarget;
    const live: Values = {
      title: (form.elements.namedItem("title") as HTMLInputElement).value,
      client_type: (form.elements.namedItem("client_type") as HTMLInputElement).value,
      budget: (form.elements.namedItem("budget") as HTMLInputElement).value,
      brief: (form.elements.namedItem("brief") as HTMLTextAreaElement).value,
    };
    setValues(live);
    const found = validate(live);
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length) {
      const first = Object.keys(found)[0];
      (form.elements.namedItem(first) as HTMLElement | null)?.focus();
      return;
    }
    busy.current = true;
    setPending(true);
    const res = await api<BriefDetail>("/briefs", { method: "POST", body: JSON.stringify(live) });
    if (!res.ok) {
      busy.current = false;
      setPending(false);
      setErrors(res.errors as Errors);
      setFormError(res.message);
      return;
    }
    toast(`Brief ${res.data.id} saved. Click "Run analysis" to find matching past projects.`);
    router.push(`/briefs/${encodeURIComponent(res.data.id)}`);
  }

  const briefLength = values.brief.trim().length;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div>
        <Link href="/" className="text-sm font-medium text-accent hover:underline">
          Back to inquiries
        </Link>
        <h1 ref={heading} tabIndex={-1} className="mt-2 text-2xl font-semibold tracking-tight outline-none sm:text-3xl">
          Add brief
        </h1>
        <p className="mt-2 text-muted">
          Paste an anonymized project inquiry. It gets the next free ID and today&apos;s date, and only this browser
          can see it. Then run the analysis to match it against your project library.
        </p>
      </div>

      <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-4 sm:p-6">
        <div>
          <label htmlFor="title" className="text-sm font-medium">
            Title <span className="text-muted">(required)</span>
          </label>
          <input
            id="title"
            name="title"
            dir="auto"
            value={values.title}
            onChange={set("title")}
            aria-invalid={!!errors.title}
            aria-describedby={errors.title ? "title-error" : undefined}
            className={`${field} mt-1 h-10`}
            placeholder="Billing integration for plan changes"
          />
          <FieldError id="title-error" message={errors.title} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="client_type" className="text-sm font-medium">
              Client type <span className="text-muted">(optional)</span>
            </label>
            <input
              id="client_type"
              name="client_type"
              dir="auto"
              value={values.client_type}
              onChange={set("client_type")}
              aria-invalid={!!errors.client_type}
              aria-describedby={errors.client_type ? "client_type-error" : undefined}
              className={`${field} mt-1 h-10`}
              placeholder="Subscription app, Germany"
            />
            <FieldError id="client_type-error" message={errors.client_type} />
          </div>
          <div>
            <label htmlFor="budget" className="text-sm font-medium">
              Budget <span className="text-muted">(optional)</span>
            </label>
            <input
              id="budget"
              name="budget"
              dir="auto"
              value={values.budget}
              onChange={set("budget")}
              aria-invalid={!!errors.budget}
              aria-describedby={errors.budget ? "budget-error" : undefined}
              className={`${field} mt-1 h-10`}
              placeholder="EUR 15,000"
            />
            <FieldError id="budget-error" message={errors.budget} />
          </div>
        </div>
        <div>
          <div className="flex items-center gap-1">
            <label htmlFor="brief" className="text-sm font-medium">
              Brief <span className="text-muted">(required)</span>
            </label>
            <InfoTip label="What to paste in the brief">
              The client&apos;s message as they wrote it, without names, emails or company details. The analysis reads
              what they ask for, looks for matching past projects and suggests questions for anything unclear.
            </InfoTip>
          </div>
          <textarea
            id="brief"
            name="brief"
            dir="auto"
            rows={9}
            value={values.brief}
            onChange={set("brief")}
            aria-invalid={!!errors.brief}
            aria-describedby={`brief-count${errors.brief ? " brief-error" : ""}`}
            className={`${field} mt-1 leading-relaxed`}
            placeholder="We run a subscription app and need billing connected so members can change their plan..."
          />
          <p id="brief-count" className={`mt-1 text-xs ${briefLength > 6000 ? "font-medium text-danger" : "text-muted"}`}>
            {briefLength.toLocaleString("en-US")} of 6,000 characters
          </p>
          <FieldError id="brief-error" message={errors.brief} />
        </div>
        {formError && !Object.keys(errors).length && (
          <p role="alert" className="text-sm font-medium text-danger">
            {formError}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={pending} className={btn.primary}>
            {pending ? "Saving..." : "Save brief"}
          </button>
          <Link href="/" className={btn.secondary}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
