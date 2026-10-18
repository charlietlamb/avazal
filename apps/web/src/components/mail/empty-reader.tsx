import { useSuspenseQuery } from "@tanstack/react-query";
import { KeyTiles } from "@/components/mail/key-tiles";
import { ReaderHeader } from "@/components/mail/reader-header";
import { keysFor } from "@/mail/keymap";
import { countsQuery, viewThreadsQuery } from "@/mail/mail-queries";
import { readerIntro } from "@/mail/reader-intro";
import { useMailRoute } from "@/mail/use-mail-route";

export function EmptyReader() {
  const { view } = useMailRoute();
  const { data: counts } = useSuspenseQuery(countsQuery);
  const { data: threads } = useSuspenseQuery(viewThreadsQuery(view));
  const intro = readerIntro(view, counts, threads.length);
  return (
    <>
      <ReaderHeader />
      <div className="flex flex-1 flex-col items-center justify-center gap-5 pb-12">
        <div className="flex flex-col items-center gap-1.5 text-center">
          <h2 className="font-medium text-[15px] text-ink leading-5">
            {intro.title}
          </h2>
          <p className="text-[13px] text-ink-faint leading-[18px]">
            {intro.subtitle}
          </p>
        </div>
        <dl className="flex w-[220px] flex-col gap-2">
          {intro.hints.map((hint) => (
            <div className="flex items-center justify-between" key={hint.label}>
              <dt className="text-[13px] text-ink-muted leading-4">
                {hint.label}
              </dt>
              <dd>
                <KeyTiles keys={hint.commands.map(keysFor)} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  );
}
