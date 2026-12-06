import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { ChainStateIcon } from "@/ledger/features/chains/chain-state-icon";
import { STATE_LABEL } from "@/ledger/features/chains/chain-states";

const countOf = (value: unknown) =>
  typeof value === "number" ? value : undefined;

function PullRequestCard({
  event,
  state,
}: {
  readonly event: EventView;
  readonly state: ChainState;
}) {
  const additions = countOf(event.data?.additions);
  const deletions = countOf(event.data?.deletions);
  const files = countOf(event.data?.changedFiles);
  return (
    <div className="mt-2 flex max-w-130 flex-col gap-2 rounded-lg bg-raised px-3.5 py-3 max-sm:max-w-full">
      <TruncatedText className="font-medium text-ink text-label/4.5">
        {event.title}
      </TruncatedText>
      <div className="flex items-center gap-2 text-ink-faint text-xs/4">
        <ChainStateIcon state={state} />
        <span className="text-ink-body">{STATE_LABEL[state]}</span>
        {files === undefined ? null : (
          <>
            <span aria-hidden>·</span>
            <span>{files === 1 ? "1 file" : `${files} files`}</span>
          </>
        )}
        {additions !== undefined && deletions !== undefined ? (
          <span className="ml-auto shrink-0 font-mono">
            {`+${additions} −${deletions}`}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function MessageQuote({ text }: { readonly text: string }) {
  return (
    <p className="mt-2 line-clamp-3 max-w-140 whitespace-pre-line py-0.5 pl-3 text-ink-body text-sm/5.25 shadow-[inset_2px_0_0_var(--color-line-strong)]">
      {text}
    </p>
  );
}

export function ChainEventDetail({
  event,
  state,
}: {
  readonly event: EventView;
  readonly state: ChainState;
}) {
  if (event.type === "github.pull_request.opened") {
    return <PullRequestCard event={event} state={state} />;
  }
  if (event.type === "slack.message.posted" && event.text) {
    return <MessageQuote text={event.text} />;
  }
  return null;
}
