import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { KbdKeys } from "@avazal/ui/components/kbd";
import { ReaderHeader } from "@/components/mail/reader/reader-header";
import { keysFor } from "@/mail/commands/keymap";
import type { ReaderIntro } from "@/mail/reader/reader-intro";

export function EmptyReader({ intro }: { readonly intro: ReaderIntro | null }) {
  return (
    <>
      <ReaderHeader />
      {intro ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 pb-12">
          <EmptyState variant="pane">
            <EmptyState.Title key={intro.title}>{intro.title}</EmptyState.Title>
            {intro.subtitle ? (
              <EmptyState.Description>{intro.subtitle}</EmptyState.Description>
            ) : null}
          </EmptyState>
          <dl className="flex w-55 flex-col gap-2">
            {intro.hints.map((hint) => (
              <div
                className="flex items-center justify-between"
                key={hint.label}
              >
                <dt className="text-ink-muted text-label leading-4">
                  {hint.label}
                </dt>
                <dd>
                  <KbdKeys keys={hint.commands.map(keysFor)} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </>
  );
}
