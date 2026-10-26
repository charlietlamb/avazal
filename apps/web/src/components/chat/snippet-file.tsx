import type { ChatFile } from "@avazal/schema/chat-message";
import { useQuery } from "@tanstack/react-query";
import { CodeBlock } from "@/components/chat/code-block";
import { FileChip } from "@/components/chat/file-chip";
import { useFileHref } from "@/components/chat/surfaces/file-image";

const MAX_LINES = 12;
const BYTES_PER_LINE = 36;
const PLAIN_TYPES: ReadonlySet<string> = new Set(["text", "post", "auto"]);

const reservedLines = (file: ChatFile) =>
  Math.min(
    MAX_LINES,
    Math.max(1, Math.ceil((file.size ?? BYTES_PER_LINE) / BYTES_PER_LINE))
  );

const languageOf = (file: ChatFile) =>
  file.fileType === null || PLAIN_TYPES.has(file.fileType)
    ? null
    : file.fileType;

const fetchText = async (href: string) => {
  const response = await fetch(href, { credentials: "include" });
  if (!response.ok) {
    throw new Error(`snippet ${response.status}`);
  }
  return response.text();
};

export function SnippetFile({ file }: { readonly file: ChatFile }) {
  const href = useFileHref()(file, "full");
  const text = useQuery({
    queryKey: ["chat", "snippet", href],
    queryFn: () => fetchText(href ?? ""),
    enabled: href !== null,
    staleTime: Number.POSITIVE_INFINITY,
  });
  if (href === null || text.isError) {
    return <FileChip file={file} />;
  }
  const code = text.data ?? "";
  const title = file.title ?? file.name;
  return (
    <CodeBlock
      code={code}
      label={
        code === "" ? title : `${title} · ${code.split("\n").length} lines`
      }
      language={languageOf(file)}
      lines={reservedLines(file)}
    />
  );
}
