import { MilkdownProvider } from "@milkdown/react";
import { DOCUMENT_PROSE } from "@/documents/document-prose";
import { RichEditor } from "@/documents/rich-editor-surface";
import "@/documents/documents.css";
export function RichDocumentEditor(props: {
  readonly value: string;
  readonly onChange: (value: string) => void;
}) {
  return (
    <div className={DOCUMENT_PROSE}>
      <MilkdownProvider>
        <RichEditor {...props} />
      </MilkdownProvider>
    </div>
  );
}
