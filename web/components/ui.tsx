"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";

// Shared class strings so every button, field and card looks the same.
export const btn = {
  primary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-accent px-5 text-sm font-semibold text-accent-contrast shadow-card transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60",
  secondary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-medium text-text transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-60",
  quiet:
    "inline-flex min-h-9 items-center justify-center gap-1 rounded-md px-2.5 text-sm font-medium text-accent transition hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-60",
  danger:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-danger px-4 text-sm font-semibold text-accent-contrast transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60",
};

export const field =
  "w-full rounded-md border border-border bg-surface px-3 py-2.5 text-base text-text transition placeholder:text-muted focus:border-accent sm:text-sm aria-[invalid=true]:border-danger";

export const card = "rounded-lg border border-border bg-surface shadow-card";

// Status chip. A "Follow up" or "Passed" decision wins over the run status (the API sends `chip`).
const chipClass: Record<string, string> = {
  "Ready to review": "bg-accent-soft text-accent",
  "Follow up": "bg-success-soft text-success",
  Passed: "bg-subtle text-muted",
  "No match": "bg-subtle text-text",
  "Run timed out": "bg-warn-soft text-warn",
  "Run failed": "bg-danger-soft text-danger",
  "Brief changed": "bg-warn-soft text-warn",
  "Not analysed": "bg-subtle text-muted",
  Open: "bg-subtle text-text",
};

export function Chip({ label }: { label: string }) {
  return (
    <span
      className={`inline-flex w-fit shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${chipClass[label] ?? "bg-subtle text-text"}`}
    >
      {label}
    </span>
  );
}

// Button that opens a small panel. Click, Enter or tap opens it; Escape, a second click or a click
// outside closes it.
function Popover({
  label,
  trigger,
  triggerClass,
  children,
}: {
  label?: string;
  trigger: ReactNode;
  triggerClass: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span ref={wrap} className="relative inline-flex align-middle">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          const rect = button.current?.getBoundingClientRect();
          if (rect) setAlignRight(rect.left + rect.width / 2 > window.innerWidth / 2);
          setOpen((o) => !o);
        }}
        className={triggerClass}
      >
        {trigger}
      </button>
      {open && (
        <span
          id={id}
          role="note"
          className={`bd-in absolute top-full z-30 mt-2 block w-80 max-w-[calc(100vw-2rem)] rounded-md border border-border bg-surface p-4 text-left text-sm font-normal leading-relaxed text-text shadow-pop ${alignRight ? "right-0" : "left-0"}`}
        >
          {children}
        </span>
      )}
    </span>
  );
}

// Small "i" button with a popover, used only where a word of guidance really helps.
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Popover
      label={label}
      triggerClass="grid size-8 place-items-center rounded-full text-muted transition hover:bg-accent-soft hover:text-accent"
      trigger={
        <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="10" cy="10" r="8" />
          <path d="M10 9v5" strokeLinecap="round" />
          <circle cx="10" cy="6.2" r="0.6" fill="currentColor" stroke="none" />
        </svg>
      }
    >
      {children}
    </Popover>
  );
}

// Compact "Runs left today" chip; the full list of demo limits opens in a popover.
export function RunsChip({ runsLeft, runsLimit }: { runsLeft: number | null; runsLimit: number }) {
  const low = runsLeft !== null && runsLeft <= 2;
  return (
    <Popover
      triggerClass={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition hover:border-accent ${low ? "border-warn bg-warn-soft text-warn" : "border-border bg-surface text-text"}`}
      trigger={
        <>
          <span aria-hidden className={`size-2 rounded-full ${low ? "bg-warn" : "bg-success"}`} />
          <span>
            Runs left today: <span className="tabular-nums">{runsLeft === null ? "..." : `${runsLeft} of ${runsLimit}`}</span>
          </span>
          <Caret />
        </>
      }
    >
      <span className="block font-semibold">Demo limits</span>
      <span className="mt-1 block text-muted">One run is one AI analysis of one brief.</span>
      <span className="mt-3 block">
        <LimitRow label="AI runs for this workspace" value={`${runsLimit} a day, reset at 00:00 UTC`} />
        <LimitRow label="AI runs from one network" value="20 an hour" />
        <LimitRow label="AI runs for everyone" value="100 a day" />
        <LimitRow label="Brief length" value="6,000 characters" />
        <LimitRow label="One import" value="20 briefs, 200 KB" />
        <LimitRow label="Workspace size" value="50 briefs, 50 projects" />
      </span>
      <span className="mt-3 block text-muted">
        Sample output, keyword matches and the timeout demo don&apos;t use a run. Reset doesn&apos;t give runs back.
        Workspaces unused for 7 days are deleted.
      </span>
    </Popover>
  );
}

function LimitRow({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex justify-between gap-3 border-t border-border py-1.5 first:border-t-0">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </span>
  );
}

export function Caret({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={`size-4 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M6 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Collapsed section for things most people don't need (tool steps, history, demo controls, API).
export function Disclosure({ summary, children, className = "" }: { summary: ReactNode; children: ReactNode; className?: string }) {
  return (
    <details className={`group rounded-md border border-border bg-surface ${className}`}>
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-4 text-sm font-medium text-text hover:bg-subtle">
        <Caret className="bd-caret text-muted" />
        {summary}
      </summary>
      <div className="border-t border-border px-4 py-4 text-sm">{children}</div>
    </details>
  );
}

// One numbered step of a guided page.
export function Step({
  n,
  title,
  hint,
  aside,
  children,
  id,
}: {
  n: number;
  title: ReactNode;
  hint?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  id: string;
}) {
  return (
    <section aria-labelledby={id} className={`${card} p-5 sm:p-7`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent">
            {n}
          </span>
          <div className="min-w-0 pt-0.5">
            <h2 id={id} className="text-lg font-semibold leading-tight">
              <span className="sr-only">Step {n}: </span>
              {title}
            </h2>
            {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
          </div>
        </div>
        {aside}
      </div>
      <div className="mt-5 flex flex-col gap-4 sm:pl-11">{children}</div>
    </section>
  );
}

// In-page confirmation panel (never a browser dialog). Escape or a click on the backdrop cancels.
export function ConfirmPanel({
  title,
  children,
  confirmLabel,
  pendingLabel,
  onConfirm,
  onCancel,
  pending,
  error,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  pending: boolean;
  error?: string;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const latest = useRef({ onCancel, pending });
  latest.current = { onCancel, pending };
  useEffect(() => {
    // Focus "Cancel" once when the panel opens; give focus back to the opener when it closes.
    const opener = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !latest.current.pending) latest.current.onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // Rendered into <body>: inside the header (which has a backdrop-filter) a fixed overlay would be
  // positioned against the header and land partly above the screen (BUG-01).
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-text/30 p-4 backdrop-blur-[2px] sm:items-center" onClick={() => !pending && onCancel()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bd-in max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-lg border border-border bg-surface p-6 shadow-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <div className="mt-2 text-sm leading-relaxed text-muted">{children}</div>
        {error && (
          <p role="alert" className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={pending} className={btn.secondary}>
            Cancel
          </button>
          <button type="button" onClick={onConfirm} disabled={pending} className={btn.danger}>
            {pending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// The first view after a full page load keeps the browser's default focus; only in-app navigations
// (and view changes such as leaving the edit form) move focus to the new heading.
let firstViewShown = false;

export function useFocusHeading(ready: boolean) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!ready) return;
    if (!firstViewShown) {
      firstViewShown = true;
      return;
    }
    ref.current?.focus({ preventScroll: true });
  }, [ready]);
  return ref;
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg bg-danger-soft p-5">
      <p className="font-medium text-danger">{message}</p>
      <button type="button" onClick={onRetry} className={btn.secondary}>
        Try again
      </button>
    </div>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-sm font-medium text-danger">
      {message}
    </p>
  );
}

// Page title block: one heading and one line on what the screen is for and what happens next.
export function PageIntro({
  title,
  lead,
  headingRef,
  back,
  action,
}: {
  title: ReactNode;
  lead: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  back?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        {back && <div className="mb-3">{back}</div>}
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight break-words sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 text-base text-muted">{lead}</p>
      </div>
      {action}
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-accent hover:underline">
      <Caret className="rotate-180" />
      {children}
    </Link>
  );
}
