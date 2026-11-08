import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { yamlFrontmatter } from "@codemirror/lang-yaml";
import { syntaxHighlighting } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
} from "@codemirror/view";
import { styleTags, tags } from "@lezer/highlight";
import { useEffect, useEffectEvent, useRef } from "react";
import {
  markdownHighlight,
  markdownTheme,
  yamlHighlight,
} from "@/documents/markdown/markdown-source-theme";

export function MarkdownSourceEditor({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const initial = useRef(value);
  const change = useEffectEvent(onChange);
  useEffect(() => {
    if (host.current === null) {
      return;
    }
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: initial.current,
        extensions: [
          yamlFrontmatter({
            content: markdown({
              base: markdownLanguage,
              extensions: {
                props: [
                  styleTags({
                    ListMark: tags.special(tags.list),
                    CodeMark: tags.monospace,
                  }),
                ],
              },
            }),
          }),
          history(),
          lineNumbers(),
          syntaxHighlighting(markdownHighlight),
          syntaxHighlighting(yamlHighlight),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          EditorView.theme(markdownTheme),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          EditorView.lineWrapping,
          placeholder("Write in Markdown…"),
          EditorView.contentAttributes.of({
            "aria-label": "Markdown document",
            role: "textbox",
            "aria-multiline": "true",
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              change(update.state.doc.toString());
            }
          }),
        ],
      }),
    });
    return () => view.destroy();
  }, []);
  return <div className="h-full min-h-80 min-w-0" ref={host} />;
}
