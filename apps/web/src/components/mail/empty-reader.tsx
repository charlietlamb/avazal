import { PaneMessage } from "@/components/layout/pane-message";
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
          <PaneMessage description={intro.subtitle} title={intro.title} />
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
