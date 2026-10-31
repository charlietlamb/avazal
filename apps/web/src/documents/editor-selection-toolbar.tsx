import { Toolbar } from "@avazal/ui/components/toolbar";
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
import { EditorLinkDialog } from "@/documents/editor-link-dialog";
import { EditorTextStyle } from "@/documents/editor-text-style";

export interface EditorSelection {
  readonly bold: boolean;
  readonly code: boolean;
  readonly heading: string;
  readonly italic: boolean;
  readonly strike: boolean;
  readonly x: number;
  readonly y: number;
}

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
  const command = (kind: "bold" | "italic" | "code" | "strike") =>
    getEditor()?.action((ctx) => {
      ctx.get(editorViewCtx).focus();
      const commands = ctx.get(commandsCtx);
      if (kind === "bold") {
        commands.call(toggleStrongCommand.key);
      }
      if (kind === "italic") {
        commands.call(toggleEmphasisCommand.key);
      }
      if (kind === "strike") {
        commands.call(toggleStrikethroughCommand.key);
      }
      if (kind === "code") {
        commands.call(toggleInlineCodeCommand.key);
      }
    });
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
        <button
          aria-label="Bold"
          aria-pressed={selection.bold}
          className={FLOATING_BAR_BUTTON}
          onClick={() => command("bold")}
          onMouseDown={(event) => event.preventDefault()}
          title="Bold"
          type="button"
        >
          <TextBIcon />
        </button>
        <button
          aria-label="Italic"
          aria-pressed={selection.italic}
          className={FLOATING_BAR_BUTTON}
          onClick={() => command("italic")}
          onMouseDown={(event) => event.preventDefault()}
          title="Italic"
          type="button"
        >
          <TextItalicIcon />
        </button>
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
        <button
          aria-label="Inline code"
          aria-pressed={selection.code}
          className={FLOATING_BAR_BUTTON}
          onClick={() => command("code")}
          onMouseDown={(event) => event.preventDefault()}
          title="Inline code"
          type="button"
        >
          <CodeIcon />
        </button>
        <button
          aria-label="Strikethrough"
          aria-pressed={selection.strike}
          className={FLOATING_BAR_BUTTON}
          onClick={() => command("strike")}
          onMouseDown={(event) => event.preventDefault()}
          title="Strikethrough"
          type="button"
        >
          <TextStrikethroughIcon />
        </button>
      </Toolbar>
      {link ? (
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
      ) : null}
    </>
  );
}
