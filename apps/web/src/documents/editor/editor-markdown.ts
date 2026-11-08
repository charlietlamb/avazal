import { withoutCode } from "@avazal/slack/canvas/canvas-fences";
import { remarkStringifyOptionsCtx } from "@milkdown/kit/core";
import type { Ctx } from "@milkdown/kit/ctx";
import {
  blockContainerTypes,
  commonmark,
  insertHrInputRule,
  remarkPreserveEmptyLinePlugin,
} from "@milkdown/kit/preset/commonmark";
import { gfm, remarkGFMPlugin } from "@milkdown/kit/preset/gfm";
import { canvasMarkdown } from "@/documents/editor/editor-canvas-nodes";

const markdownPreset = commonmark.filter(
  (plugin) =>
    plugin !== insertHrInputRule &&
    plugin !== remarkPreserveEmptyLinePlugin.plugin &&
    plugin !== remarkPreserveEmptyLinePlugin.options
);

export const markdownPlugins = [markdownPreset, gfm, canvasMarkdown].flat();

const BULLET = /^[ \t]*([*+-])[ \t]+\S/m;

const bulletOf = (source: string): "*" | "+" | "-" => {
  const bullet = BULLET.exec(withoutCode(source))?.[1];
  return bullet === "*" || bullet === "+" ? bullet : "-";
};

export const configureMarkdown = (ctx: Ctx, source = "") => {
  ctx.update(remarkStringifyOptionsCtx, (options) => ({
    ...options,
    bullet: bulletOf(source),
    rule: "-" as const,
  }));
  ctx.set(remarkGFMPlugin.options.key, { tablePipeAlign: false });
  ctx.update(blockContainerTypes.key, (types) => [...types, "callout"]);
};

const FINAL_NEWLINE = /\n$/;

export const withSourceEnding = (source: string, serialized: string) =>
  source.endsWith("\n") ? serialized : serialized.replace(FINAL_NEWLINE, "");
