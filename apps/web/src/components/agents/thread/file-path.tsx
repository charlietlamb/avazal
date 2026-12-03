import { useCopy } from "@avazal/ui/hooks/use-copy";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@phosphor-icons/react";
import { fileKindOf } from "@/components/chat/files/file-kind";
import { fileExtension } from "@/lib/storage/file-name";

export function FilePath({ path }: { readonly path: string }) {
  const { copied, copy } = useCopy(path);
  const name = path.slice(path.lastIndexOf("/") + 1);
  const kind = fileKindOf(fileExtension(name));
  const Glyph = copied ? CheckIcon : kind.icon;
  return (
    <button
      aria-label={copied ? `Copied ${path}` : `Copy ${path}`}
      className={`inline-flex items-baseline gap-1 rounded-xs px-0.5 text-ink underline decoration-line-strong underline-offset-2 outline-none hover:decoration-ink ${FOCUS_RING}`}
      data-file-path={path}
      onClick={() => copy(path)}
      title={path}
      type="button"
    >
      <Glyph
        aria-hidden="true"
        className={cn("size-3.5 shrink-0 translate-y-0.5", kind.tone)}
      />
      {name}
    </button>
  );
}
