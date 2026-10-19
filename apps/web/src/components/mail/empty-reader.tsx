import type { Tab, TabCounts } from "@avazal/schema/mail-ai";
import { Kbd } from "@avazal/ui/components/ui/kbd";
import { ReaderHeader } from "@/components/mail/reader-header";
import { readerIntro } from "@/mail/reader-intro";

export function EmptyReader({
  counts,
  tab,
}: {
  readonly counts: TabCounts | null;
  readonly tab: Tab;
}) {
  const intro = counts ? readerIntro(tab, counts) : null;
  return (
    <>
      <ReaderHeader />
      {intro ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 pb-12">
          <div className="flex flex-col items-center gap-1.5 text-center">
            <h2 className="font-medium text-[15px] text-ink leading-5">
              {intro.title}
            </h2>
            <p className="text-[13px] text-ink-faint leading-[18px]">
              {intro.subtitle}
            </p>
          </div>
          {intro.browsable ? (
            <dl className="flex w-[220px] items-center justify-between">
              <dt className="text-[13px] text-ink-muted leading-4">
                Move down / up
              </dt>
              <dd aria-hidden className="flex gap-1">
                <Kbd variant="tile">J</Kbd>
                <Kbd variant="tile">K</Kbd>
              </dd>
            </dl>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
