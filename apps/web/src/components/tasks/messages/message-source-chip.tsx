import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { FileChip } from "@avazal/ui/components/file-chip/file-chip";
import { MessagePreview } from "@/components/tasks/messages/message-preview";
import { MessagePill } from "@/components/tasks/messages/message-refs";
import { useJumpToMessage } from "@/components/tasks/messages/use-jump-to-message";

export function MessageSourceChip({
  refValue,
  onOpen,
  onRemove,
}: {
  readonly refValue: TaskRef;
  readonly onOpen: () => void;
  readonly onRemove: () => void;
}) {
  const jump = useJumpToMessage();
  return (
    <FileChip className="pr-1" data-design="todo-new-link">
      <MessagePreview refValue={refValue}>
        <FileChip.Body
          onClick={(event) =>
            jump(refValue, event.metaKey || event.ctrlKey, onOpen)
          }
          render={<button type="button" />}
        >
          <MessagePill
            className="bg-transparent px-0 text-xs hover:bg-transparent"
            done={false}
            refValue={refValue}
          />
        </FileChip.Body>
      </MessagePreview>
      <FileChip.Remove aria-label="Remove message" onClick={onRemove} />
    </FileChip>
  );
}
