import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { type KeyboardEvent, useLayoutEffect, useRef } from "react";
import { Composer } from "@/components/chat/composer/frame/composer";
import { EditComposer } from "@/components/chat/composer/variants/edit-composer";
import { EditComposerProvider } from "@/components/chat/composer/variants/edit-composer-provider";
import type { CellExit } from "@/components/tasks/cells/editors/cell-input";
import { useAddTaskFiles } from "@/components/tasks/files/task-files-context";
import { useTasks } from "@/components/tasks/tasks-context";

export interface Point {
  readonly x: number;
  readonly y: number;
}

const placeCaretAt = ({ x, y }: Point) => {
  const root = document.activeElement;
  const position = document.caretPositionFromPoint(x, y);
  if (
    root instanceof HTMLElement &&
    root.isContentEditable &&
    position !== null &&
    root.contains(position.offsetNode)
  ) {
    document.getSelection()?.collapse(position.offsetNode, position.offset);
  }
};

export function RichCellInput({
  at = null,
  card = false,
  className,
  initial,
  label,
  onExit,
}: {
  readonly at?: Point | null;
  readonly card?: boolean;
  readonly className?: string;
  readonly initial: RichText;
  readonly label: string;
  readonly onExit: (exit: CellExit, content: RichText | null) => void;
}) {
  const { conversation } = useTasks("conversation");
  const addFiles = useAddTaskFiles();
  const settled = useRef(false);
  const edited = useRef<RichText | null>(null);
  const opened = useRef(at);
  useLayoutEffect(() => {
    if (opened.current !== null) {
      placeCaretAt(opened.current);
    }
  }, []);
  const leave = (exit: CellExit, content?: RichText | null) => {
    if (settled.current) {
      return;
    }
    settled.current = true;
    onExit(exit, content === undefined ? edited.current : content);
  };
  const keyDown = (event: KeyboardEvent<HTMLElement>) => {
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
      onFiles={
        addFiles === null
          ? undefined
          : (files) => {
              if (addFiles.intoText) {
                leave("save");
              }
              addFiles.add(files);
            }
      }
      onSave={(content) => leave("save", content)}
    >
      {card ? (
        <EditComposer
          cardClassName="-mx-2 -my-1 px-0 py-1"
          hint={false}
          inputClassName={cn("max-h-none overflow-visible", className)}
          onKeyDown={keyDown}
        />
      ) : (
        <>
          <Composer.Frame className="w-full min-w-0" onKeyDown={keyDown}>
            <Composer.Suggestions />
            <Composer.Input
              className={cn("-mx-2", className)}
              primary={false}
            />
          </Composer.Frame>
          <Composer.Link />
        </>
      )}
    </EditComposerProvider>
  );
}
