import { Badge } from "@avazal/ui/components/badge";
import type { BadgeTone } from "@avazal/ui/lib/badge-styles";
import { fileExtension } from "@/mail/compose-attachments";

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
