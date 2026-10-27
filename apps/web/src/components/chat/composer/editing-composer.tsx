import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { KbdChord } from "@avazal/ui/components/kbd";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ComposerSeed } from "@/chat/composer/chat-write";
import { useComposer } from "@/chat/composer/use-composer";
import { ComposerSurface } from "@/components/chat/composer/composer-surface";

const FOCUSED: ComposerSeed = {
  content: null,
  picking: false,
  state: { focused: true },
  target: "stream",
};

export function EditingComposer({
  className,
  conversation,
  initial,
  messageId,
  onCancel,
  onSave,
}: {
  readonly className?: string;
  readonly conversation: Conversation;
  readonly initial: RichText;
  readonly messageId: ExternalId;
  readonly onCancel: () => void;
  readonly onSave: (content: RichText) => void;
}) {
  const composer = useComposer({
    conversation,
    mode: { kind: "edit", messageId, initial },
    seed: FOCUSED,
    onCancel,
    onSubmit: (submission) => onSave(submission.content),
  });
  const ready = composer.ready;
  return (
    <ComposerSurface
      className={className}
      composer={composer}
      footer={
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-2xs text-ink-subtle leading-3.5">
            Esc to cancel
          </span>
          <button
            className={`flex h-6.5 items-center rounded-sm px-2.5 font-medium text-ink text-xs shadow-line outline-none transition-colors hover:bg-alpha-4 ${FOCUS_RING}`}
            onClick={onCancel}
            onMouseDown={(event) => event.preventDefault()}
            type="button"
          >
            Cancel
          </button>
          <button
            aria-keyshortcuts="Enter"
            className={cn(
              "flex h-6.5 items-center gap-1.5 rounded-sm px-2.5 font-medium text-xs outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring/40",
              ready
                ? "bg-brand text-primary-foreground"
                : "bg-disabled text-disabled-foreground"
            )}
            disabled={!ready}
            onClick={composer.submit}
            onMouseDown={(event) => event.preventDefault()}
            type="button"
          >
            Save
            <KbdChord
              aria-hidden
              className={ready ? undefined : "text-disabled-key"}
              keys="enter"
              variant="brand-label"
            />
          </button>
        </div>
      }
      label="Edit message"
      placeholder="Message"
    />
  );
}
