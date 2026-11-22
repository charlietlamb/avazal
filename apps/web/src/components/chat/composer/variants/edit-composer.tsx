import type { KeyboardEvent } from "react";
import { Composer } from "@/components/chat/composer/frame/composer";

export function EditComposer({
  cardClassName,
  hint = true,
  inputClassName,
  onKeyDown,
}: {
  readonly cardClassName?: string;
  readonly hint?: boolean;
  readonly inputClassName?: string;
  readonly onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
}) {
  return (
    <>
      <Composer.Frame
        className="flex w-full min-w-0 flex-col gap-2"
        onKeyDown={onKeyDown}
      >
        <Composer.Suggestions />
        <Composer.EditCard className={cardClassName}>
          <Composer.Input className={inputClassName} primary={false} />
        </Composer.EditCard>
        <Composer.Footer className={hint ? undefined : "justify-end"}>
          {hint && <Composer.Hint>Esc to cancel · ↵ to save</Composer.Hint>}
          <Composer.Cancel />
          <Composer.Save />
        </Composer.Footer>
      </Composer.Frame>
      <Composer.Link />
    </>
  );
}
