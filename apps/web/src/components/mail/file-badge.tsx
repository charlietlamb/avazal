import { cn } from "@avazal/ui/lib/utils";
import { fileExtension } from "@/mail/compose-attachments";

const TONES: Readonly<Record<string, string>> = {
  PDF: "bg-file-pdf text-file-pdf-foreground",
  CSV: "bg-file-csv text-file-csv-foreground",
  XLS: "bg-file-csv text-file-csv-foreground",
  XLSX: "bg-file-csv text-file-csv-foreground",
};

export function FileBadge({ filename }: { readonly filename: string }) {
  const extension = fileExtension(filename);
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-[22px] shrink-0 items-center justify-center rounded font-semibold text-[7px] tracking-wide",
        TONES[extension] ?? "bg-selected text-ink-muted"
      )}
    >
      {extension || "FILE"}
    </span>
  );
}
