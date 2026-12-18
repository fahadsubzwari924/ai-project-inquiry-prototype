import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-start gap-4 rounded-lg border border-border bg-surface p-6">
      <p className="font-mono text-sm text-muted">404</p>
      <h1 className="text-xl font-semibold">We can&apos;t find that page</h1>
      <p className="text-muted">
        The link may be old or mistyped, or the brief or project isn&apos;t in this workspace. Each browser has its own
        private workspace, and Reset deletes what you added.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/"
          className="inline-flex h-10 items-center rounded-md bg-accent px-4 text-sm font-medium text-accent-contrast hover:opacity-90"
        >
          Back to inquiries
        </Link>
        <Link href="/projects" className="inline-flex h-10 items-center rounded-md border border-border px-4 text-sm font-medium hover:bg-ground">
          Project library
        </Link>
      </div>
    </div>
  );
}
