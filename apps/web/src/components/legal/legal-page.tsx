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
      <main className="mx-auto flex max-w-[680px] flex-col gap-12 px-6 pt-12 pb-24">
        <header className="flex flex-col gap-4">
          <h1 className="text-balance font-light text-[40px] leading-[44px] tracking-[-0.04em]">
            {title}
          </h1>
          <p className="font-mono text-[13px] text-muted-foreground">
            Last updated {updated}
          </p>
          <div className="text-[16px] text-muted-foreground leading-7">
            {intro}
          </div>
        </header>
        {sections.map((section) => (
          <section className="flex flex-col gap-3" key={section.heading}>
            <h2 className="text-balance font-[450] text-[20px] tracking-[-0.01em]">
              {section.heading}
            </h2>
            <div className="flex flex-col gap-3 text-[15px] text-foreground/85 leading-7 [&_a]:underline [&_a]:underline-offset-4 [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-2">
              {section.body}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
