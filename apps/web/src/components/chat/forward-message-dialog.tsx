import type { Conversation } from "@avazal/schema/chat";
import type { ConversationId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { mrkdwnToRichText } from "@avazal/slack/mrkdwn";
import { Button } from "@avazal/ui/components/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@avazal/ui/components/ui/dialog";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import {
  conversationSpeaker,
  conversationTitle,
  conversationWithId,
  isChannel,
  type Members,
} from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  DIALOG_BUTTON,
  DIALOG_FRAME,
  DIALOG_TITLE,
} from "@/components/chat/delete-message-dialog";
import { MessageQuote } from "@/components/chat/message-quote";

const SUGGESTIONS = 6;

const KIND_LABEL: Record<Conversation["kind"], string> = {
  channel: "Channel",
  private: "Private channel",
  dm: "DM",
  group: "Group DM",
  self: "You",
};

const FIELD =
  "rounded-control bg-alpha-4 ring-1 ring-ring-line ring-inset focus-within:ring-edge";

const forwardTargets = (
  conversations: readonly Conversation[],
  members: Members,
  query: string
): readonly Conversation[] => {
  const needle = query.trim().toLowerCase();
  return conversations
    .filter((conversation) => !(conversation.archived || conversation.readOnly))
    .filter((conversation) =>
      conversationTitle(conversation, members).toLowerCase().includes(needle)
    )
    .slice(0, SUGGESTIONS);
};

function TargetRow({
  conversation,
  onPick,
}: {
  readonly conversation: Conversation;
  readonly onPick: (id: ConversationId) => void;
}) {
  const { me, members } = useChatDirectory();
  const speaker = conversationSpeaker(conversation, members, me);
  return (
    <button
      className="flex h-8 w-full shrink-0 items-center gap-2.5 rounded-item px-2 text-left outline-none hover:bg-chip focus-visible:bg-chip"
      onClick={() => onPick(conversation.id)}
      type="button"
    >
      {speaker === null ? (
        <span className="w-5 shrink-0 text-center text-ink-muted text-label">
          #
        </span>
      ) : (
        <ChatAvatar speaker={speaker} />
      )}
      <span className="min-w-0 flex-1 truncate font-medium text-ink-secondary text-label leading-4">
        {conversationTitle(conversation, members)}
      </span>
      <span className="text-2xs text-ink-subtle leading-3.5">
        {KIND_LABEL[conversation.kind]}
      </span>
    </button>
  );
}

function ForwardForm({
  message,
  onClose,
  onForward,
}: {
  readonly message: ChatMessage;
  readonly onClose: () => void;
  readonly onForward: (
    message: ChatMessage,
    target: ConversationId,
    note: string
  ) => Promise<unknown>;
}) {
  const { capabilities, conversations, members } = useChatDirectory();
  const [query, setQuery] = useState("");
  const form = useAppForm({
    defaultValues: { note: "", target: null as ConversationId | null },
    onSubmit: async ({ value }) => {
      if (value.target !== null) {
        await onForward(message, value.target, value.note);
        onClose();
      }
    },
  });
  useShortcut("enter", {
    meta: true,
    onTrigger: () => {
      form.handleSubmit().catch(() => undefined);
    },
  });
  const provider = capabilities?.linkOut?.label ?? null;
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit().catch(() => undefined);
      }}
    >
      <form.Field name="target">
        {(field) => {
          const picked =
            field.state.value === null
              ? undefined
              : conversationWithId(conversations, field.state.value);
          const options = forwardTargets(
            [...conversations.values()],
            members,
            query
          );
          return (
            <div className="flex flex-col gap-1.5">
              <div
                className={cn(
                  FIELD,
                  "flex min-h-8 items-center gap-1.5 py-1 pr-1 pl-2.5"
                )}
              >
                <span className="text-ink-subtle text-label leading-4">To</span>
                {picked === undefined ? null : (
                  <span className="flex h-6 items-center gap-1.5 rounded-item bg-alpha-8 px-1.5">
                    <span className="font-medium text-ink text-xs">
                      {isChannel(picked) ? "# " : ""}
                      {conversationTitle(picked, members)}
                    </span>
                    <button
                      aria-label="Remove"
                      className="text-ink-subtle text-xs hover:text-ink"
                      onClick={() => field.handleChange(null)}
                      type="button"
                    >
                      ×
                    </button>
                  </span>
                )}
                {picked === undefined ? (
                  <input
                    aria-label="Forward to"
                    autoFocus
                    className="min-w-0 flex-1 bg-transparent text-ink text-label leading-4 outline-none placeholder:text-ink-subtle"
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search channels and people"
                    value={query}
                  />
                ) : null}
              </div>
              {picked === undefined && options.length > 0 ? (
                <div className="flex flex-col rounded-lg border-edge border-thin bg-raised p-1">
                  {options.map((conversation) => (
                    <TargetRow
                      conversation={conversation}
                      key={conversation.id}
                      onPick={(id) => {
                        field.handleChange(id);
                        setQuery("");
                      }}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          );
        }}
      </form.Field>
      <form.Field name="note">
        {(field) => (
          <textarea
            aria-label="Add a message"
            className={cn(
              FIELD,
              "h-14 shrink-0 resize-none px-2.5 py-2 text-ink text-label outline-none placeholder:text-ink-subtle"
            )}
            onChange={(event) => field.handleChange(event.target.value)}
            placeholder="Add a message, if you'd like"
            value={field.state.value}
          />
        )}
      </form.Field>
      <MessageQuote
        className="ring-1 ring-border ring-inset"
        message={message}
        withPlace
      />
      <div className="flex items-center gap-2">
        <span className="flex-1 text-ink-subtle text-xs">
          {provider === null
            ? "Sends a link to the message."
            : `Sends a link. ${provider} shows the preview.`}
        </span>
        <Button
          className={DIALOG_BUTTON}
          onClick={onClose}
          size="mail"
          type="button"
          variant="line"
        >
          Cancel
        </Button>
        <form.Subscribe
          selector={(state) =>
            [state.values.target, state.isSubmitting] as const
          }
        >
          {([target, submitting]) => (
            <Button
              className={DIALOG_BUTTON}
              disabled={target === null || submitting}
              size="mail"
              type="submit"
              variant="brand"
            >
              {submitting ? "Forwarding…" : "Forward"}
              <KbdChord aria-hidden keys="mod+enter" variant="brand-label" />
            </Button>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}

export const noteContent = (note: string) =>
  note.trim() === "" ? null : mrkdwnToRichText(note.trim());

export function ForwardMessageDialog({
  message,
  onClose,
  onForward,
}: {
  readonly message: ChatMessage | null;
  readonly onClose: () => void;
  readonly onForward: (
    message: ChatMessage,
    target: ConversationId,
    note: string
  ) => Promise<unknown>;
}) {
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open={message !== null}
    >
      <DialogContent
        className={cn(DIALOG_FRAME, "sm:max-w-120")}
        showCloseButton={false}
      >
        <DialogTitle className={DIALOG_TITLE}>Forward message</DialogTitle>
        {message === null ? null : (
          <ForwardForm
            message={message}
            onClose={onClose}
            onForward={onForward}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
