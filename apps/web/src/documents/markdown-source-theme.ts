import { yamlLanguage } from "@codemirror/lang-yaml";
import { HighlightStyle } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";

export const markdownHighlight = HighlightStyle.define([
  { tag: tags.heading, color: "var(--color-ink)", fontWeight: "600" },
  { tag: tags.strong, fontWeight: "600" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: [tags.link, tags.propertyName], color: "var(--color-code-type)" },
  {
    tag: [tags.url, tags.comment, tags.contentSeparator, tags.meta],
    color: "var(--color-code-comment)",
  },
  { tag: [tags.monospace, tags.string], color: "var(--color-code-string)" },
  {
    tag: [tags.number, tags.atom, tags.special(tags.list)],
    color: "var(--color-code-number)",
  },
  {
    tag: [tags.processingInstruction, tags.punctuation],
    color: "var(--color-ink-faint)",
    fontWeight: "400",
  },
]);

export const yamlHighlight = HighlightStyle.define(
  [{ tag: tags.content, color: "var(--color-code-string)" }],
  { scope: yamlLanguage }
);

export const markdownTheme = EditorView.theme({
  "&": {
    height: "100%",
    color: "var(--color-code-plain)",
    background: "transparent",
    fontSize: "13px",
  },
  ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "20px" },
  ".cm-content": { padding: "12px 0", caretColor: "var(--color-ink)" },
  ".cm-gutters": {
    background: "transparent",
    color: "var(--color-ink-ghost)",
    border: "none",
    fontSize: "12px",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    minWidth: "52px",
    padding: "0 16px 0 8px",
  },
  ".cm-line": { padding: "0 24px 0 0" },
  ".cm-activeLine, .cm-activeLineGutter": {
    background: "var(--color-alpha-4)",
  },
  ".cm-activeLineGutter": { color: "var(--color-ink-muted)" },
  "&.cm-focused": { outline: "none" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
    { background: "var(--color-selected)" },
});
