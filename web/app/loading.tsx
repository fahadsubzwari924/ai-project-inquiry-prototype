// Skeleton shown while a route segment loads.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading" className="flex animate-pulse flex-col gap-8">
      <div className="h-10 w-2/3 max-w-md rounded-md bg-border" />
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-24 rounded-lg bg-border" />
        ))}
      </div>
      <div className="h-72 rounded-lg bg-border" />
    </div>
  );
}
