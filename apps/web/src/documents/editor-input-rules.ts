import {
  blockquoteSchema,
  bulletListSchema,
  codeBlockSchema,
  hrSchema,
  listItemSchema,
  paragraphSchema,
} from "@milkdown/kit/preset/commonmark";
import {
  InputRule,
  textblockTypeInputRule,
  wrappingInputRule,
} from "@milkdown/kit/prose/inputrules";
import { TextSelection } from "@milkdown/kit/prose/state";
import { findWrapping } from "@milkdown/kit/prose/transform";
import { $inputRule } from "@milkdown/kit/utils";

const QUOTE = /^"\s$/;
const CODE = /^```$/;
const DIVIDER = /^(?:---|___\s|\*\*\*\s)$/;
const TASK = /^\[( |x)?\]\s$/;

export const editorInputRules = [
  $inputRule(
    (ctx) =>
      new InputRule(DIVIDER, (state, _match, start, end) => {
        const tr = state.tr.replaceWith(start - 1, end, [
          hrSchema.type(ctx).create(),
          paragraphSchema.type(ctx).create(),
        ]);
        return tr.setSelection(TextSelection.create(tr.doc, start + 1));
      })
  ),
  $inputRule((ctx) => wrappingInputRule(QUOTE, blockquoteSchema.type(ctx))),
  $inputRule((ctx) => textblockTypeInputRule(CODE, codeBlockSchema.type(ctx))),
  $inputRule(
    (ctx) =>
      new InputRule(TASK, (state, match, start, end) => {
        const tr = state.tr.delete(start, end);
        const { $from } = tr.selection;
        const item = listItemSchema.type(ctx);
        if ($from.depth > 1 && $from.node(-1).type === item) {
          return tr.setNodeAttribute(
            $from.before(-1),
            "checked",
            match[1] === "x"
          );
        }
        const range = $from.blockRange();
        const wrapping =
          range && findWrapping(range, bulletListSchema.type(ctx));
        if (range === null || !wrapping) {
          return null;
        }
        tr.wrap(range, wrapping);
        return tr.setNodeAttribute(
          tr.selection.$from.before(-1),
          "checked",
          match[1] === "x"
        );
      })
  ),
];
