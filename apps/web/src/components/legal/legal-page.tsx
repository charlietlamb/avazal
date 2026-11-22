import type { ReactNode } from "react";
import { LandingMark } from "@/components/landing/landing-mark";
import { LandingShell } from "@/components/landing/landing-shell";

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
    <LandingShell>
      <article className="flex max-w-160 flex-1 flex-col gap-14 pt-24 pb-20 sm:pt-32">
        <header className="flex flex-col items-start gap-11">
          <LandingMark />
          <div className="flex flex-col gap-5">
            <h1 className="text-balance font-display font-medium text-display-sm text-ink tracking-display-sm sm:text-display">
              {title}
            </h1>
            <p className="text-label text-muted-foreground">
              Last updated {updated}
            </p>
          </div>
          <div className="text-pretty text-muted-foreground text-page">
            {intro}
          </div>
        </header>
        {sections.map((section) => (
          <section className="flex flex-col gap-4" key={section.heading}>
            <h2 className="text-balance font-display font-medium text-ink text-page tracking-control">
              {section.heading}
            </h2>
            <div className="flex flex-col gap-4 text-pretty text-base text-ink-secondary leading-7 [&_a:hover]:decoration-ink [&_a]:text-ink [&_a]:underline [&_a]:decoration-ink/30 [&_a]:underline-offset-4 [&_code]:font-mono [&_code]:text-ink [&_code]:text-sm [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-2.5">
              {section.body}
            </div>
          </section>
        ))}
      </article>
    </LandingShell>
  );
}
