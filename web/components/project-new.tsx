"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ProjectForm } from "@/components/project-form";
import { useToast } from "@/components/toast";
import { useFocusHeading } from "@/components/ui";

export function ProjectNew() {
  const router = useRouter();
  const toast = useToast();
  const heading = useFocusHeading(true);
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div>
        <Link href="/projects" className="text-sm font-medium text-accent hover:underline">
          Back to project library
        </Link>
        <h1 ref={heading} tabIndex={-1} className="mt-2 text-2xl font-semibold tracking-tight outline-none sm:text-3xl">
          Add project
        </h1>
        <p className="mt-2 text-muted">
          Add an anonymized past project. It gets the next free ID, and the next analysis run can match it.
        </p>
      </div>
      <ProjectForm
        onSaved={(p) => {
          toast(`Project ${p.id} saved. The next analysis run can match it.`);
          router.push(`/projects/${encodeURIComponent(p.id)}`);
        }}
        onCancel={() => router.push("/projects")}
      />
    </div>
  );
}
