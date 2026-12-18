"use client";

// Error boundary for route segments. Must be a Client Component.
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto flex max-w-lg flex-col items-start gap-4 rounded-lg border border-border bg-surface p-6">
      <h1 className="text-xl font-semibold">This page didn&apos;t load</h1>
      <p className="text-muted">Something went wrong on our side. Your data is safe. Try again, or head back home.</p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="h-10 rounded-md bg-accent px-4 text-sm font-medium text-accent-contrast hover:opacity-90"
        >
          Try again
        </button>
        <a href="/" className="inline-flex h-10 items-center rounded-md border border-border px-4 text-sm font-medium hover:bg-ground">
          Go home
        </a>
      </div>
    </div>
  );
}
