import type { Member } from "@avazal/schema/chat";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@avazal/ui/components/ui/dialog";
import { cn } from "@avazal/ui/lib/utils";
import { DIALOG_SURFACE } from "@/components/chat/delete-message-dialog";
import {
  firstNames,
  MAX_RECIPIENTS,
} from "@/components/chat/new-message/new-message-picker";
import {
  closeNewMessage,
  useNewMessageOpen,
} from "@/components/chat/new-message/new-message-store";
import { PickerResults } from "@/components/chat/new-message/picker-results";
import { RecipientChip } from "@/components/chat/new-message/recipient-chip";
import { useNewMessage } from "@/components/chat/new-message/use-new-message";
import { MemberPhoto } from "@/components/chat/profile/member-photo";

const RULE = "border-border border-b-thin";

function GroupPreview({ picked }: { readonly picked: readonly Member[] }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-8">
      <span className="flex">
        {picked.map((member) => (
          <MemberPhoto
            className="size-8 rounded-control text-label ring-2 ring-panel"
            key={member.externalId}
            member={member}
          />
        ))}
      </span>
      <p className="font-semibold text-ink text-label leading-4">
        {firstNames(picked)}
      </p>
      <p className="text-center text-ink-muted text-xs">
        {picked.length === 1
          ? `Opens your direct messages with ${firstNames(picked)}.`
          : `This starts a new group DM. Up to ${MAX_RECIPIENTS} people besides you.`}
      </p>
    </div>
  );
}

function NewMessageForm() {
  const picker = useNewMessage();
  const showPreview = picker.query.trim() === "" && picker.picked.length > 0;
  return (
    <>
      <div
        className={cn(
          RULE,
          "flex min-h-11 flex-wrap items-center gap-1.5 px-4 py-1.5"
        )}
      >
        <span className="w-6 shrink-0 text-ink-subtle text-label leading-4">
          To
        </span>
        {picker.picked.map((member) => (
          <RecipientChip
            key={member.externalId}
            member={member}
            onRemove={() => picker.remove(member)}
          />
        ))}
        <input
          aria-label="To"
          autoFocus
          className="h-6 min-w-24 flex-1 bg-transparent text-ink text-label leading-4 outline-none placeholder:text-ink-subtle"
          onChange={(event) => picker.setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (picker.onKey(event.key)) {
              event.preventDefault();
            }
          }}
          placeholder={picker.picked.length === 0 ? "Search people" : ""}
          value={picker.query}
        />
      </div>
      <PickerResults
        active={picker.active}
        items={picker.items}
        onChoose={picker.choose}
      />
      {showPreview ? <GroupPreview picked={picker.picked} /> : null}
      <button
        className="rounded-b-xl border-border border-t-thin px-4 py-3.5 text-left text-ink-subtle text-label outline-none hover:text-ink-muted focus-visible:text-ink-muted disabled:hover:text-ink-subtle"
        disabled={picker.picked.length === 0 || picker.opening}
        onClick={picker.submit}
        type="button"
      >
        {picker.picked.length === 0
          ? "Pick someone to message"
          : `Message ${firstNames(picker.picked)}`}
      </button>
    </>
  );
}

export function NewMessageDialog() {
  const open = useNewMessageOpen();
  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) {
          closeNewMessage();
        }
      }}
      open={open}
    >
      <DialogContent
        className={cn(
          DIALOG_SURFACE,
          "gap-0 overflow-hidden bg-panel p-0 sm:max-w-130"
        )}
        showCloseButton={false}
      >
        <div className={cn(RULE, "flex h-11 shrink-0 items-center px-4")}>
          <DialogTitle className="flex-1 font-semibold text-ink text-label leading-4">
            New message
          </DialogTitle>
          <span className="text-2xs text-ink-subtle leading-3.5">Esc</span>
        </div>
        {open ? <NewMessageForm /> : null}
      </DialogContent>
    </Dialog>
  );
}
