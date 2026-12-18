import { Suspense } from "react";
import { ProjectView } from "@/components/project-view";

// The route param is read inside Suspense (Cache Components). Unknown IDs get HTTP 404 from
// proxy.ts before rendering starts; ProjectView also shows the not-found page after a client navigation.
async function ProjectRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let projectId = id;
  try {
    projectId = decodeURIComponent(id);
  } catch {
    // keep the raw value
  }
  return <ProjectView id={projectId} />;
}

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading project...</p>}>
      <ProjectRoute params={params} />
    </Suspense>
  );
}
