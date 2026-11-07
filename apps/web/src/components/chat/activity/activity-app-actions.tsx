import type { AppButton } from "@/chat/app-content/app-content";
import { BlockButton } from "@/components/chat/blocks/block-button";
import { DotsIcon } from "@/components/chat/chat-icons";

const MAX_ROW_BUTTONS = 2;

export function ActivityAppActions({
  actions,
}: {
  readonly actions: readonly AppButton[];
}) {
  return (
    <>
      {actions.slice(0, MAX_ROW_BUTTONS).map((button, index) => (
        <BlockButton
          button={button}
          id={`row:${index}`}
          key={`action:${index}`}
          size="sm"
        />
      ))}
      <span className="flex size-5.5 items-center justify-center text-icon">
        <DotsIcon />
      </span>
    </>
  );
}
