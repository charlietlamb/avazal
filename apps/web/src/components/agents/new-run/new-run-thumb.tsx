import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { useFileHref } from "@/components/chat/surfaces/file-image";

const THUMB =
  "size-4 shrink-0 rounded-tile bg-chip object-cover ring-[1.5px] ring-menu not-first:-ml-1";

export function NewRunThumb({ file }: { readonly file: ChatFile }) {
  const href = useFileHref()(file, "thumb");
  return href === null ? (
    <span className={THUMB} />
  ) : (
    <img alt="" className={THUMB} height={16} src={href} width={16} />
  );
}
