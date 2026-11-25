import { type ReactNode, useMemo } from "react";
import { LandingFooter } from "@/components/landing/landing-footer";
import { SiteHeader } from "@/components/landing/site-header";
import { LegalContents } from "@/components/legal/legal-contents";
import { LEGAL_UPDATED, PRIVACY_EMAIL } from "@/components/legal/legal-meta";
import { NewTabBackdrop } from "@/components/new-tab/background/new-tab-backdrop";

export interface LegalSection {
  readonly body: ReactNode;
  readonly heading: string;
}

const anchorOf = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const BODY =
  "flex flex-col gap-3.5 text-muted-foreground text-title leading-6.5 [&_a]:text-foreground [&_a]:underline [&_a]:decoration-foreground/30 [&_a]:underline-offset-4 [&_a:hover]:decoration-foreground [&_code]:font-mono [&_code]:text-foreground [&_code]:text-label [&_li]:relative [&_li]:pl-4 [&_li]:before:absolute [&_li]:before:top-2.75 [&_li]:before:left-0 [&_li]:before:size-1 [&_li]:before:rounded-full [&_li]:before:bg-ink-faint [&_strong]:font-normal [&_strong]:text-foreground [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-2.5";

export function LegalPage({
  title,
  intro,
  sections,
}: {
  readonly title: string;
  readonly intro: ReactNode;
  readonly sections: readonly LegalSection[];
}) {
  const anchors = useMemo(
    () => sections.map(({ heading }) => ({ heading, id: anchorOf(heading) })),
    [sections]
  );
  return (
    <div
      className="relative isolate flex min-h-svh flex-col bg-panel text-foreground"
      data-landing
    >
      <div className="absolute inset-x-0 top-0 h-130 opacity-35 dark:opacity-22">
        <NewTabBackdrop background={null} />
      </div>
      <div aria-hidden className="titlebar absolute inset-x-0 top-0 h-10" />
      <SiteHeader />
      <main className="relative flex flex-1 justify-center gap-24 px-6 pt-20 pb-30 sm:px-10">
        <article className="flex w-full max-w-160 flex-col">
          <h1 className="text-balance font-display font-medium text-display-sm text-ink tracking-display-sm">
            {title}
          </h1>
          <div className="mt-4.5 text-base text-muted-foreground leading-6.75">
            {intro}
          </div>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-1 border-border border-t pt-5 text-label text-muted-foreground">
            <span>Last updated {LEGAL_UPDATED}</span>
            <a
              className="hover:text-foreground"
              href={`mailto:${PRIVACY_EMAIL}`}
            >
              {PRIVACY_EMAIL}
            </a>
          </div>
          <div className="mt-14 flex flex-col gap-12">
            {sections.map((section, index) => (
              <section
                className="flex scroll-mt-24 flex-col gap-3.5"
                id={anchors[index]?.id}
                key={section.heading}
              >
                <h2 className="text-balance font-medium text-foreground text-page tracking-control">
                  {section.heading}
                </h2>
                <div className={BODY}>{section.body}</div>
              </section>
            ))}
          </div>
        </article>
        <LegalContents anchors={anchors} />
      </main>
      <div className="relative border-border border-t px-6 sm:px-10">
        <LandingFooter />
      </div>
    </div>
  );
}
