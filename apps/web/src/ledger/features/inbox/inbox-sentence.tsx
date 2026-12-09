import { firstName, rowPhrase } from "@/ledger/features/inbox/inbox-phrase";
import type { InboxView } from "@/ledger/queries/compose-inbox";

export function InboxSentence({ view }: { readonly view: InboxView }) {
  const text = rowPhrase(view);
  const name = [view.asker.name, view.cause?.name]
    .filter((full): full is string => full !== undefined)
    .map(firstName)
    .find((first) => text.includes(first));
  if (name === undefined) {
    return text;
  }
  const at = text.indexOf(name);
  return (
    <>
      {text.slice(0, at)}
      <span className="text-ink-secondary">{name}</span>
      {text.slice(at + name.length)}
    </>
  );
}
