import { Toolbar } from "@avazal/ui/components/toolbar";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import {
  FLOATING_BAR,
  FLOATING_BAR_BUTTON,
  FLOATING_BAR_DIVIDER,
} from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { commandsCtx, type Editor, editorViewCtx } from "@milkdown/kit/core";
import {
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleLinkCommand,
  toggleStrongCommand,
  turnIntoTextCommand,
  wrapInHeadingCommand,
} from "@milkdown/kit/preset/commonmark";
import { toggleStrikethroughCommand } from "@milkdown/kit/preset/gfm";
import {
  CodeIcon,
  LinkIcon,
  TextBIcon,
  TextItalicIcon,
  TextStrikethroughIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { EditorLinkDialog } from "@/documents/editor/editor-link-dialog";
import { EditorTextStyle } from "@/documents/editor/editor-text-style";

export interface EditorSelection {
  readonly bold: boolean;
  readonly code: boolean;
  readonly heading: string;
  readonly italic: boolean;
  readonly strike: boolean;
  readonly x: number;
  readonly y: number;
}

export const TOOLBAR_WIDTH = 248;
export const TOOLBAR_OFFSET = 40;

const MARKS = [
  {
    kind: "bold",
    label: "Bold",
    icon: TextBIcon,
    command: toggleStrongCommand,
  },
  {
    kind: "italic",
    label: "Italic",
    icon: TextItalicIcon,
    command: toggleEmphasisCommand,
  },
  {
    kind: "code",
    label: "Inline code",
    icon: CodeIcon,
    command: toggleInlineCodeCommand,
  },
  {
    kind: "strike",
    label: "Strikethrough",
    icon: TextStrikethroughIcon,
    command: toggleStrikethroughCommand,
  },
] as const;

type Mark = (typeof MARKS)[number];

export function EditorSelectionToolbar({
  getEditor,
  selection,
}: {
  readonly getEditor: () => Editor | undefined;
  readonly selection: EditorSelection;
}) {
  const [link, setLink] = useState(false);
  const focus = () =>
    getEditor()?.action((ctx) => ctx.get(editorViewCtx).focus());
  const markButton = (mark: Mark) => (
    <button
      aria-label={mark.label}
      aria-pressed={selection[mark.kind]}
      className={FLOATING_BAR_BUTTON}
      key={mark.kind}
      onClick={() =>
        getEditor()?.action((ctx) => {
          ctx.get(editorViewCtx).focus();
          ctx.get(commandsCtx).call(mark.command.key);
        })
      }
      onMouseDown={(event) => event.preventDefault()}
      title={mark.label}
      type="button"
    >
      <mark.icon />
    </button>
  );
  return (
    <>
      <Toolbar
        aria-label="Text formatting"
        className={cn(
          FLOATING_BAR,
          "absolute z-20 w-62 max-w-full justify-between overflow-visible"
        )}
        onKeyDown={(event) => {
          if (event.defaultPrevented) {
            return;
          }
          if (event.key === "Escape") {
            event.preventDefault();
            focus();
          }
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            const buttons = Array.from(
              event.currentTarget.querySelectorAll<HTMLButtonElement>("button")
            );
            if (!(event.target instanceof HTMLButtonElement)) {
              return;
            }
            const current = buttons.indexOf(event.target);
            if (current < 0) {
              return;
            }
            event.preventDefault();
            const direction = event.key === "ArrowRight" ? 1 : -1;
            buttons[
              (current + direction + buttons.length) % buttons.length
            ]?.focus();
          }
        }}
        style={{ left: selection.x, top: selection.y }}
      >
        <EditorTextStyle
          onChange={(heading) =>
            getEditor()?.action((ctx) => {
              ctx.get(editorViewCtx).focus();
              if (heading === "text") {
                ctx.get(commandsCtx).call(turnIntoTextCommand.key);
              } else {
                ctx
                  .get(commandsCtx)
                  .call(wrapInHeadingCommand.key, Number(heading));
              }
            })
          }
          onClose={focus}
          value={selection.heading}
        />
        <span aria-hidden className={FLOATING_BAR_DIVIDER} />
        {MARKS.slice(0, 2).map(markButton)}
        <button
          aria-label="Add link"
          className={FLOATING_BAR_BUTTON}
          onClick={() => setLink(true)}
          onMouseDown={(event) => event.preventDefault()}
          title="Add link"
          type="button"
        >
          <LinkIcon />
        </button>
        {MARKS.slice(2).map(markButton)}
      </Toolbar>
      <DialogPresence value={link}>
        {() => (
          <EditorLinkDialog
            onClose={() => {
              setLink(false);
              focus();
            }}
            onLink={(href) =>
              getEditor()?.action((ctx) => {
                ctx.get(editorViewCtx).focus();
                ctx.get(commandsCtx).call(toggleLinkCommand.key, { href });
              })
            }
          />
        )}
      </DialogPresence>
    </>
  );
}
