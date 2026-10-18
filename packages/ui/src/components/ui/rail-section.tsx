import type { ReactNode } from "react";
import { PageHeading } from "@avazal/ui/components/ui/page-heading";

export function RailSection({
  children,
  title,
}: {
  readonly children: ReactNode;
  readonly title: string;
}) {
  return (
    <section className="flex shrink-0 flex-col gap-1.5">
      <div className="flex h-6 items-center">
        <PageHeading as="h2" className="min-w-0" size="label" title={title} />
      </div>
      <div>{children}</div>
    </section>
  );
}
