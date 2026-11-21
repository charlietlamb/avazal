import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { type KeyboardEvent, useRef } from "react";
import { Composer } from "@/components/chat/composer/frame/composer";
import { EditComposer } from "@/components/chat/composer/variants/edit-composer";
import { EditComposerProvider } from "@/components/chat/composer/variants/edit-composer-provider";
import type { CellExit } from "@/components/tasks/cells/editors/cell-input";
import { useTasks } from "@/components/tasks/tasks-context";

export function RichCellInput({
  card = false,
  className,
  initial,
  label,
  onExit,
}: {
  readonly card?: boolean;
  readonly className?: string;
  readonly initial: RichText;
  readonly label: string;
  readonly onExit: (exit: CellExit, content: RichText | null) => void;
}) {
  const { conversation } = useTasks();
  const settled = useRef(false);
  const edited = useRef<RichText | null>(null);
  const leave = (exit: CellExit, content = edited.current) => {
    if (settled.current) {
      return;
    }
    settled.current = true;
    onExit(exit, content);
  };
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Tab" && !event.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      leave(event.shiftKey ? "previous" : "next");
    }
  };
  return (
    <EditComposerProvider
      conversation={conversation}
      initial={initial}
      label={label}
      onBlur={() => leave("blur")}
      onCancel={() => leave("cancel")}
      onChange={(content) => {
        edited.current = content;
      }}
      onSave={(content) => leave("save", content)}
    >
      <div className="flex w-full min-w-0" onKeyDown={keyDown}>
        {card ? (
          <EditComposer inputClassName={className} />
        ) : (
          <>
            <Composer.Frame className="w-full min-w-0">
              <Composer.Suggestions />
              <Composer.Input
                className={cn("-mx-2", className)}
                primary={false}
              />
            </Composer.Frame>
            <Composer.Link />
          </>
        )}
      </div>
    </EditComposerProvider>
  );
}
