import { Composer } from "@/components/chat/composer/frame/composer";

export function EditComposer({
  inputClassName,
}: {
  readonly inputClassName?: string;
}) {
  return (
    <>
      <Composer.Frame className="flex w-full min-w-0 flex-col gap-2">
        <Composer.Suggestions />
        <Composer.EditCard>
          <Composer.Input className={inputClassName} primary={false} />
        </Composer.EditCard>
        <Composer.Footer>
          <Composer.Hint>Esc to cancel · ↵ to save</Composer.Hint>
          <Composer.Cancel />
          <Composer.Save />
        </Composer.Footer>
      </Composer.Frame>
      <Composer.Link />
    </>
  );
}
