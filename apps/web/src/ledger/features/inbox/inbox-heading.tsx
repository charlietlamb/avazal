import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import {
  clearedPhrase,
  firstName,
  placeLabel,
  rowPhrase,
} from "@/ledger/features/inbox/inbox-phrase";
import { stageLine } from "@/ledger/features/inbox/inbox-stage-line";
import { shortAge } from "@/ledger/lib/age";
import { isNativeAsk } from "@/ledger/queries/compose-inbox";
import type { InboxDetailView } from "@/ledger/queries/compose-inbox-detail";

export function InboxHeading({ view }: { readonly view: InboxDetailView }) {
  const { item, asker } = view;
  const native = isNativeAsk(item);
  const nativeContext =
    item.stage === "done" ? clearedPhrase(view) : rowPhrase(view);
  const age = ` · ${shortAge(item.lastAskedAt)} ago`;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        {!native && <PersonAvatar person={asker} size={18} />}
        <p className="min-w-0 truncate text-ink-faint text-label/4.5">
          {native ? (
            nativeContext
          ) : (
            <>
              <span className="font-medium text-ink">
                {firstName(asker.name)}
              </span>
              {` asked you in ${placeLabel(item)}`}
            </>
          )}
          {age}
        </p>
      </div>
      <h2 className="wrap-anywhere font-semibold text-ink text-page/7 tracking-[-0.012em]">
        {item.title}
      </h2>
      <p className="text-ink-muted text-label/4.5">{stageLine(view)}</p>
    </div>
  );
}
