import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { type KeyboardEvent, useRef } from "react";
import { useComposerEngine } from "@/chat/composer/editor/use-composer-engine";
import type { ComposerSeed } from "@/chat/composer/sending/chat-write";
import { Composer } from "@/components/chat/composer/frame/composer";
import { ComposerProvider } from "@/components/chat/composer/frame/composer-provider";
import type { CellExit } from "@/components/tasks/cells/editors/cell-input";
import { useTasks } from "@/components/tasks/tasks-context";

const FOCUSED: ComposerSeed = {
  content: null,
  picking: false,
  state: { focused: true },
  target: "stream",
};

export function RichCellInput({
  className,
  initial,
  label,
  onExit,
}: {
  readonly className?: string;
  readonly initial: RichText;
  readonly label: string;
  readonly onExit: (exit: CellExit, content: RichText | null) => void;
}) {
  const { conversation } = useTasks();
  const settled = useRef(false);
  const edited = useRef(false);
  const dialog = useRef(false);
  const leave = (exit: CellExit) => {
    if (settled.current) {
      return;
    }
    settled.current = true;
    onExit(exit, edited.current ? composer.read() : null);
  };
  const composer = useComposerEngine({
    attach: false,
    conversation,
    initial,
    label,
    mode: { kind: "note" },
    onBlur: () => {
      if (!dialog.current) {
        leave("blur");
      }
    },
    onCancel: () => leave("cancel"),
    onChange: () => {
      edited.current = true;
    },
    onSubmit: () => {
      leave("save");
      return "sent";
    },
    placeholder: "",
    seed: FOCUSED,
  });
  dialog.current = composer.state.dialog !== "none";
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" && !event.shiftKey && composer.state.empty) {
      leave("save");
    } else if (event.key === "Tab" && !event.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      leave(event.shiftKey ? "previous" : "next");
    }
  };
  return (
    <ComposerProvider
      actions={composer.actions}
      meta={composer.meta}
      state={composer.state}
    >
      <Composer.Frame className="w-full min-w-0" onKeyDown={keyDown}>
        <Composer.Suggestions />
        <Composer.Input className={cn("-mx-2", className)} primary={false} />
      </Composer.Frame>
      <Composer.Link />
    </ComposerProvider>
  );
}
