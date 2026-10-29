import { Button } from "@avazal/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { Toolbar } from "@avazal/ui/components/toolbar";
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
  DotsThreeIcon,
  LinkIcon,
  TextBIcon,
  TextItalicIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { EditorLinkDialog } from "@/documents/editor-link-dialog";

export interface EditorSelection {
  readonly bold: boolean;
  readonly code: boolean;
  readonly heading: string;
  readonly italic: boolean;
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
  const command = (kind: "bold" | "italic" | "code") =>
    getEditor()?.action((ctx) => {
      ctx.get(editorViewCtx).focus();
      const commands = ctx.get(commandsCtx);
      if (kind === "bold") {
        commands.call(toggleStrongCommand.key);
      }
      if (kind === "italic") {
        commands.call(toggleEmphasisCommand.key);
      }
      if (kind === "code") {
        commands.call(toggleInlineCodeCommand.key);
      }
    });
  return (
    <>
      <Toolbar
        aria-label="Text formatting"
        className="absolute z-20 h-8 w-55 justify-between gap-0 overflow-visible rounded-[7px] border border-border bg-raised px-2.5 py-0 shadow-sm"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            focus();
          }
        }}
        style={{ left: selection.x, top: selection.y }}
      >
        <select
          aria-label="Text style"
          className="mr-1 w-16 border-border border-r bg-transparent pr-2 text-xs"
          onChange={(event) => {
            const heading = event.target.value;
            getEditor()?.action((ctx) => {
              ctx.get(editorViewCtx).focus();
              if (heading === "text") {
                ctx.get(commandsCtx).call(turnIntoTextCommand.key);
              } else {
                ctx
                  .get(commandsCtx)
                  .call(wrapInHeadingCommand.key, Number(heading));
              }
            });
          }}
          value={selection.heading}
        >
          <option value="text">Text</option>
          <option value="1">H1</option>
          <option value="2">H2</option>
          <option value="3">H3</option>
        </select>
        <Button
          aria-label="Bold"
          aria-pressed={selection.bold}
          onClick={() => command("bold")}
          onMouseDown={(event) => event.preventDefault()}
          size="icon-xs"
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
          variant="quiet"
        >
          <TextItalicIcon />
        </Button>
        <Button
          aria-label="Add link"
          onClick={() => setLink(true)}
          onMouseDown={(event) => event.preventDefault()}
          size="icon-xs"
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
          variant="quiet"
        >
          <CodeIcon />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                aria-label="More formatting"
                size="icon-xs"
                variant="quiet"
              />
            }
          >
            <DotsThreeIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem
              onClick={() =>
                getEditor()?.action((ctx) => {
                  ctx.get(editorViewCtx).focus();
                  ctx.get(commandsCtx).call(toggleStrikethroughCommand.key);
                })
              }
            >
              Strikethrough
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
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
