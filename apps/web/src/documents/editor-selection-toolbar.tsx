import { Button } from "@avazal/ui/components/button";
import { Toolbar, ToolbarDivider } from "@avazal/ui/components/toolbar";
import { FLOATING_PANEL } from "@avazal/ui/lib/popup";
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
          FLOATING_PANEL,
          "absolute z-20 h-9 w-62 max-w-full justify-between gap-0.5 overflow-visible p-1 [&_button[aria-pressed=true]]:bg-selected [&_button[aria-pressed=true]]:text-ink"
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
        <ToolbarDivider />
        <Button
          aria-label="Bold"
          aria-pressed={selection.bold}
          onClick={() => command("bold")}
          onMouseDown={(event) => event.preventDefault()}
          size="icon-xs"
          title="Bold"
          variant="quiet"
        >
          <TextBIcon />
        </Button>
        <Button
          aria-label="Italic"
          aria-pressed={selection.italic}
          onClick={() => command("italic")}
          onMouseDown={(event) => event.preventDefault()}
          size="icon-xs"
          title="Italic"
          variant="quiet"
        >
          <TextItalicIcon />
        </Button>
        <Button
          aria-label="Add link"
          onClick={() => setLink(true)}
          onMouseDown={(event) => event.preventDefault()}
          size="icon-xs"
          title="Add link"
          variant="quiet"
        >
          <LinkIcon />
        </Button>
        <Button
          aria-label="Inline code"
          aria-pressed={selection.code}
          onClick={() => command("code")}
          onMouseDown={(event) => event.preventDefault()}
          size="icon-xs"
          title="Inline code"
          variant="quiet"
        >
          <CodeIcon />
        </Button>
        <Button
          aria-label="Strikethrough"
          aria-pressed={selection.strike}
          onClick={() => command("strike")}
          onMouseDown={(event) => event.preventDefault()}
          size="icon-xs"
          title="Strikethrough"
          variant="quiet"
        >
          <TextStrikethroughIcon />
        </Button>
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
