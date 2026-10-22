import type { ReactNode } from "react";
import { SiteHeader } from "@/components/layout/site-header";

export interface LegalSection {
  readonly body: ReactNode;
  readonly heading: string;
}

export function LegalPage({
  title,
  updated,
  intro,
  sections,
}: {
  readonly title: string;
  readonly updated: string;
  readonly intro: ReactNode;
  readonly sections: readonly LegalSection[];
}) {
  return (
    <div className="min-h-svh bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto flex max-w-170 flex-col gap-12 px-6 pt-12 pb-24">
        <header className="flex flex-col gap-4">
          <h1 className="text-balance font-light text-display-sm leading-11 tracking-display-sm">
            {title}
          </h1>
          <p className="font-mono text-label text-muted-foreground">
            Last updated {updated}
          </p>
          <div className="text-base text-muted-foreground leading-7">
            {intro}
          </div>
        </header>
        {sections.map((section) => (
          <section className="flex flex-col gap-3" key={section.heading}>
            <h2 className="text-balance font-book text-xl tracking-control">
              {section.heading}
            </h2>
            <div className="flex flex-col gap-3 text-foreground/85 text-title leading-7 [&_a]:underline [&_a]:underline-offset-4 [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-2">
              {section.body}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
