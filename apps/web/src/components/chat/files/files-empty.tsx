import type { FileFilter } from "@avazal/schema/chat-surfaces";
import { emptyFilesCopy } from "@/chat/file-kinds";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { FileOutlineIcon } from "@/components/chat/surfaces/surface-icons";

export function FilesEmpty({ filter }: { readonly filter: FileFilter }) {
  return <ListEmpty icon={<FileOutlineIcon />} {...emptyFilesCopy(filter)} />;
}
