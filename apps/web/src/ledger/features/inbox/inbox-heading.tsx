import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { firstName, placeLabel } from "@/ledger/features/inbox/inbox-phrase";
import { stageLine } from "@/ledger/features/inbox/inbox-stage-line";
import { shortAge } from "@/ledger/lib/age";
import type { InboxDetailView } from "@/ledger/queries/compose-inbox-detail";

export function InboxHeading({ view }: { readonly view: InboxDetailView }) {
  const { item, asker } = view;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <PersonAvatar person={asker} size={18} />
        <p className="min-w-0 truncate text-ink-faint text-label/4.5">
          <span className="font-medium text-ink">{firstName(asker.name)}</span>
          {` asked you in ${placeLabel(item)} · ${shortAge(item.lastAskedAt)} ago`}
        </p>
      </div>
      <h2 className="wrap-anywhere font-semibold text-ink text-page/7 tracking-[-0.012em]">
        {item.title}
      </h2>
      <p className="text-ink-muted text-label/4.5">{stageLine(view)}</p>
    </div>
  );
}
