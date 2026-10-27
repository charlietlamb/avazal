import { ROW_OUTLINE_BUTTON } from "@/components/chat/row-button-styles";
import { CheckIcon } from "@/components/mail/nav-icons";

export function ActivityDoneButton({
  onDone,
}: {
  readonly onDone: () => void;
}) {
  return (
    <button className={ROW_OUTLINE_BUTTON} onClick={onDone} type="button">
      <CheckIcon className="size-2.75 text-ink-secondary" />
      Done
    </button>
  );
}
