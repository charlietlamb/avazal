import type { FileFilter } from "@avazal/schema/chat-surfaces";
import { emptyFilesCopy } from "@/chat/file-kinds";
import { SurfaceEmpty } from "@/components/chat/surfaces/surface-empty";

export function FilesEmpty({ filter }: { readonly filter: FileFilter }) {
  return <SurfaceEmpty {...emptyFilesCopy(filter)} />;
}
