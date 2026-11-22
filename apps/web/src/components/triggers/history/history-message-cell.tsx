import type { RunView } from "@avazal/schema/agents/runs/run";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { firstName } from "@/mail/compose/recipients/addresses";
import type { RunAuthor } from "@/triggers/trigger-history";

export function HistoryMessageCell({
  author,
  run,
}: {
  readonly author: RunAuthor | null;
  readonly run: RunView;
}) {
  return (
    <span className="flex h-full min-w-0 flex-1 items-center gap-2 pr-3 pl-9.5 text-label leading-4.5">
      {author === null ? null : (
        <>
          <ContactAvatar
            className="rounded-tile"
            email={author.id}
            image={author.image}
            name={author.name}
            size={18}
          />
          <span className="shrink-0 font-medium text-ink">
            {firstName(author.name)}
          </span>
        </>
      )}
      <span className="min-w-0 flex-1 truncate text-ink-body">{run.title}</span>
    </span>
  );
}
