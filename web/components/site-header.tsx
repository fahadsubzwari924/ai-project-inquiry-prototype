import Link from "next/link";
import { DemoBadge } from "@/components/demo-badge";
import { ResetDemo } from "@/components/reset-demo";

export const PRODUCT_NAME = "BriefDesk";

const NAV = [
  { href: "/", label: "Inquiries" },
  { href: "/import", label: "Import" },
  { href: "/projects", label: "Project library" },
] as const;

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-surface/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-md bg-accent text-sm font-semibold text-accent-contrast">
            B
          </span>
          <span className="min-w-0">
            <span className="block font-semibold leading-tight text-text">{PRODUCT_NAME}</span>
            <span className="block text-xs leading-tight text-muted">
              Demo: deciding which project inquiries to pursue, on FastAPI, PostgreSQL and React
            </span>
          </span>
        </Link>
        <nav aria-label="Main" className="-mx-1.5 flex flex-wrap items-center sm:mx-0 sm:gap-1">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="inline-flex min-h-10 items-center whitespace-nowrap rounded-md px-1.5 text-sm font-medium text-text transition hover:bg-subtle sm:px-3"
            >
              {n.label}
            </Link>
          ))}
          <ResetDemo />
        </nav>
      </div>
    </header>
  );
}

// Demo badge and data notice: always visible, but small.
export function DataNotice() {
  return (
    <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 pt-4 sm:px-6">
      <DemoBadge />
      <p className="text-xs text-muted">
        Use anonymized data only. What you add is private to this browser. Reset deletes it permanently. Workspaces
        unused for 7 days are deleted.
      </p>
    </div>
  );
}
