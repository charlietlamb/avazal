import { DialogFrame } from "@avazal/ui/components/dialog-frame";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { RecipientField } from "@avazal/ui/components/recipient-field";
import { ChatDialog } from "@/components/chat/chat-dialog";
import {
  firstNames,
  MAX_RECIPIENTS,
} from "@/components/chat/new-message/new-message-picker";
import { closeNewMessage } from "@/components/chat/new-message/new-message-store";
import { PickerResults } from "@/components/chat/new-message/picker-results";
import { RecipientChip } from "@/components/chat/new-message/recipient-chip";
import { useNewMessage } from "@/components/chat/new-message/use-new-message";
import { InlineError } from "@/components/errors/inline-error";

export function NewMessageForm({
  onClose = closeNewMessage,
}: {
  readonly onClose?: () => void;
}) {
  const picker = useNewMessage(onClose);
  return (
    <ChatDialog
      onClose={onClose}
      open
      pending={picker.opening}
      title="New message"
      width="picker"
    >
      <RecipientField>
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
          className="h-6 min-w-24 flex-1 bg-transparent text-ink text-label outline-none placeholder:text-ink-subtle"
          onChange={(event) => picker.setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (!(event.metaKey || event.ctrlKey) && picker.onKey(event.key)) {
              event.preventDefault();
            }
          }}
          placeholder={picker.picked.length === 0 ? "Search people" : ""}
          value={picker.query}
        />
      </RecipientField>
      <div className="h-54 overflow-y-auto">
        {picker.directoryError === null ? null : (
          <InlineError
            error={picker.directoryError}
            onRetry={picker.retryDirectory}
            subject="recipients"
          />
        )}
        {picker.loading && picker.items.length === 0 ? (
          <div className="pt-3 text-ink-muted text-label" role="status">
            Loading people…
          </div>
        ) : (
          <PickerResults
            active={picker.active}
            empty={
              picker.directoryError === null ? "No people or groups match" : ""
            }
            items={picker.items}
            onChoose={picker.choose}
          />
        )}
      </div>
      {picker.picked.length === 0 ? null : (
        <DialogFrame.Note>
          {picker.picked.length === 1
            ? `Opens your direct messages with ${firstNames(picker.picked)}.`
            : `This starts a new group DM. Up to ${MAX_RECIPIENTS} people besides you.`}
        </DialogFrame.Note>
      )}
      {picker.error === null ? null : (
        <DialogFrame.Failure
          reason={picker.error}
          title="Couldn't open the conversation"
        />
      )}
      <DialogFooter
        disabled={picker.picked.length === 0}
        label={
          picker.picked.length === 0
            ? "New message"
            : `Message ${firstNames(picker.picked)}`
        }
        onCancel={onClose}
        onConfirm={picker.submit}
        pending={picker.opening}
        pendingLabel="Opening…"
      >
        {picker.picked.length === 0 ? "Pick someone to message" : null}
      </DialogFooter>
    </ChatDialog>
  );
}
