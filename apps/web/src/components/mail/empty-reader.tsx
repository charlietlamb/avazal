import { KeyTiles } from "@/components/mail/key-tiles";
import { ReaderHeader } from "@/components/mail/reader-header";
import { keysFor } from "@/mail/keymap";
import type { ReaderIntro } from "@/mail/reader-intro";

export function EmptyReader({ intro }: { readonly intro: ReaderIntro | null }) {
  return (
    <>
      <ReaderHeader />
      {intro ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 pb-12">
          <div className="flex w-[400px] max-w-full flex-col items-center gap-1.5 text-center">
            <h2
              className="font-medium text-[15px] text-ink leading-5"
              key={intro.title}
            >
              {intro.title}
            </h2>
            <p
              className="text-[13px] text-ink-faint leading-[18px]"
              key={intro.subtitle}
            >
              {intro.subtitle}
            </p>
          </div>
          <dl className="flex w-[220px] flex-col gap-2">
            {intro.hints.map((hint) => (
              <div
                className="flex items-center justify-between"
                key={hint.label}
              >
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
      ) : null}
    </>
  );
}
