import type { FileEntry } from "@avazal/schema/chat/surfaces";
import { CodeText } from "@avazal/ui/components/code/code-text";
import { NoPreview } from "@/components/chat/files/no-preview";
import { useFileText } from "@/components/chat/files/use-file-text";

export function TextPreview({ entry }: { readonly entry: FileEntry }) {
  const { text } = useFileText(entry.file);
  if (text.isError) {
    return <NoPreview entry={entry} failed />;
  }
  return (
    <div className="min-h-0 flex-1 overflow-auto py-8 pr-10 pl-6">
      <CodeText
        className="code-lines"
        code={text.data ?? ""}
        language={entry.file.fileType}
      />
    </div>
  );
}
