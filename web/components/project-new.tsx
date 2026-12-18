"use client";

import { useRouter } from "next/navigation";
import { OwnDataSteps } from "@/components/own-data-guide";
import { ProjectForm } from "@/components/project-form";
import { useToast } from "@/components/toast";
import { BackLink, PageIntro, useFocusHeading } from "@/components/ui";

export function ProjectNew() {
  const router = useRouter();
  const toast = useToast();
  const heading = useFocusHeading(true);
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <PageIntro
        back={<BackLink href="/projects">Project library</BackLink>}
        headingRef={heading}
        title="Add project"
        lead="Add an anonymized past project. It gets the next free ID, and the next analysis run can match it."
      />
      <OwnDataSteps current={1} />
      <ProjectForm
        onSaved={(p) => {
          toast(`Project ${p.id} saved. The next analysis run can match it.`, {
            label: "Next: Add a brief",
            run: () => router.push("/briefs/new"),
          });
          router.push(`/projects/${encodeURIComponent(p.id)}`);
        }}
        onCancel={() => router.push("/projects")}
      />
    </div>
  );
}
