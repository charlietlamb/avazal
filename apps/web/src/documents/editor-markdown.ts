import { remarkStringifyOptionsCtx } from "@milkdown/kit/core";
import type { Ctx } from "@milkdown/kit/ctx";
import {
  blockContainerTypes,
  commonmark,
  insertHrInputRule,
  remarkPreserveEmptyLinePlugin,
} from "@milkdown/kit/preset/commonmark";
import { gfm } from "@milkdown/kit/preset/gfm";
import { canvasMarkdown } from "@/documents/editor-canvas-nodes";

const markdownPreset = commonmark.filter(
  (plugin) =>
    plugin !== insertHrInputRule &&
    plugin !== remarkPreserveEmptyLinePlugin.plugin &&
    plugin !== remarkPreserveEmptyLinePlugin.options
);

export const markdownPlugins = [markdownPreset, gfm, canvasMarkdown].flat();

export const configureMarkdown = (ctx: Ctx) => {
  ctx.update(remarkStringifyOptionsCtx, (options) => ({
    ...options,
    bullet: "-" as const,
  }));
  ctx.update(blockContainerTypes.key, (types) => [...types, "callout"]);
};
