import type { DraftId } from "@avazal/schema/mail";

export function ComposePane({ draftId }: { readonly draftId: DraftId | null }) {
  return (
    <header
      className="flex h-12 shrink-0 items-center border-border border-b px-5"
      data-draft={draftId ?? undefined}
    >
      <h2 className="font-medium text-[13px] text-ink leading-4">
        New message
      </h2>
    </header>
  );
}
