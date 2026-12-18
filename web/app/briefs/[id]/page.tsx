import { Suspense } from "react";
import { BriefView } from "@/components/brief-view";

// The route param is read inside Suspense (Cache Components). Unknown IDs get HTTP 404 from
// proxy.ts before rendering starts; BriefView also shows the not-found page after a client navigation.
async function BriefRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let briefId = id;
  try {
    briefId = decodeURIComponent(id);
  } catch {
    // keep the raw value
  }
  return <BriefView id={briefId} />;
}

export default function BriefPage({ params }: PageProps<"/briefs/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading brief...</p>}>
      <BriefRoute params={params} />
    </Suspense>
  );
}
