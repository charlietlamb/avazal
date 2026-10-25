import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { cn } from "@avazal/ui/lib/utils";
import type { ComposerSeed } from "@/chat/composer/chat-write";
import { useComposer } from "@/chat/composer/use-composer";
import { PencilIcon } from "@/components/chat/chat-icons";
import {
  COMPOSER_STRIP,
  COMPOSER_STRIP_ACTION,
} from "@/components/chat/composer/composer-styles";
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
      header={
        <div className={COMPOSER_STRIP}>
          <PencilIcon />
          <span className="min-w-0 flex-1 truncate text-ink-secondary">
            Editing message
          </span>
          <button
            className={COMPOSER_STRIP_ACTION}
            onClick={onCancel}
            onMouseDown={(event) => event.preventDefault()}
            type="button"
          >
            Cancel
          </button>
        </div>
      }
      label="Edit message"
      placeholder="Message"
      trailing={
        <button
          aria-keyshortcuts="Enter"
          className={cn(
            "flex h-6 items-center gap-1.5 rounded-sm px-2.5 font-medium text-xs outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring/40",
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
          <kbd
            aria-hidden
            className={cn(
              "font-medium font-sans text-2xs",
              ready ? "text-brand-key-foreground" : "text-disabled-key"
            )}
          >
            ↵
          </kbd>
        </button>
      }
    />
  );
}
