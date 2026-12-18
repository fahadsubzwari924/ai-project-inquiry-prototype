// The one place the "Demo data" note is rendered. Keep it visible on every page.
export function DemoBadge() {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full bg-subtle px-2.5 py-1 text-xs font-medium text-muted"
      title="Anonymized sample records. Nothing here is connected to a real inquiry source."
    >
      <span aria-hidden className="size-1.5 rounded-full bg-success" />
      Demo data: not connected to live systems
    </span>
  );
}
