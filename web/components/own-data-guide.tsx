"use client";

import Link from "next/link";
import { btn } from "@/components/ui";

// "Test it with your own data" (build-spec §7): add a past project, add a brief, run the analysis.
// Only existing screens; this file just points the way.
const STEPS = [
  {
    title: "Add a past project",
    text: "A project you finished: what you built and for what kind of client.",
    href: "/projects/new",
  },
  {
    title: "Add a brief",
    text: "Paste an inquiry you received. Leave out names.",
    href: "/briefs/new",
  },
  {
    title: "Run analysis",
    text: "Click \"Run analysis\" on your brief's page, then open each match to check it.",
  },
] as const;

function StepNumber({ n, active = true }: { n: number; active?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${
        active ? "bg-accent text-accent-contrast" : "bg-surface text-accent ring-1 ring-border"
      }`}
    >
      {n}
    </span>
  );
}

// The start panel at the top of "/".
export function OwnDataPanel() {
  return (
    <section aria-labelledby="own-data-heading" className="rounded-lg border border-accent/30 bg-accent-soft p-5 sm:p-7">
      <h2 id="own-data-heading" className="text-xl font-semibold sm:text-2xl">
        Test it with your own data
      </h2>
      <p className="mt-1 text-muted">Three steps, about five minutes. What you add stays private to this browser.</p>

      <ol className="mt-5 grid gap-3 lg:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
            <div className="flex items-start gap-3">
              <StepNumber n={i + 1} />
              <div className="min-w-0">
                <p className="font-medium">{s.title}</p>
                <p className="mt-0.5 text-sm text-muted">{s.text}</p>
              </div>
            </div>
            {"href" in s && (
              <Link href={s.href} className={`${i === 0 ? btn.primary : btn.secondary} mt-auto w-full sm:w-fit`}>
                {s.title}
              </Link>
            )}
          </li>
        ))}
      </ol>

      <p className="mt-4 text-sm text-muted">
        The AI searches your projects together with the sample ones. To match only yours, delete the samples one by one
        in the{" "}
        <Link href="/projects" className="inline-flex min-h-6 items-center font-medium text-accent hover:underline">
          Project library
        </Link>
        . Reset demo brings them back.
      </p>
    </section>
  );
}

// The slim bar on /projects/new (step 1) and /briefs/new (step 2): where you are and what comes next.
export function OwnDataSteps({ current }: { current: 1 | 2 }) {
  return (
    <nav aria-label="Test it with your own data" className="rounded-md border border-border bg-accent-soft px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="font-medium">Test it with your own data: step {current} of 3</p>
        {current === 1 ? (
          <Link href="/briefs/new" className={`${btn.quiet} bg-surface`}>
            Next: Add a brief
          </Link>
        ) : (
          <Link href="/projects/new" className={`${btn.quiet} bg-surface`}>
            Add another past project
          </Link>
        )}
      </div>
      <ol className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
        {STEPS.map((s, i) => (
          <li key={s.title} aria-current={i + 1 === current ? "step" : undefined} className="flex items-center gap-2">
            <StepNumber n={i + 1} active={i + 1 === current} />
            <span className={i + 1 === current ? "font-medium" : "text-muted"}>{s.title}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-muted">
        {current === 1
          ? "Save your project, then add a brief. Add more projects first if you like."
          : "Save the brief, then click \"Run analysis\" on its page."}
      </p>
    </nav>
  );
}
