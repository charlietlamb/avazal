import { Badge } from "@avazal/ui/components/badge/badge";
import type { BadgeTone } from "@avazal/ui/lib/styles/buttons/badge-styles";
import { fileExtension } from "@/lib/storage/file-name";

const TONES: Readonly<Record<string, BadgeTone<"file">>> = {
  PDF: "pdf",
  CSV: "sheet",
  XLS: "sheet",
  XLSX: "sheet",
};

export function FileBadge({ filename }: { readonly filename: string }) {
  const extension = fileExtension(filename);
  return (
    <Badge aria-hidden tone={TONES[extension] ?? "neutral"} variant="file">
      {extension || "FILE"}
    </Badge>
  );
}
