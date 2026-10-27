import { emptyFilesCopy, type FileFilters } from "@/chat/file-kinds";
import { ListEmpty } from "@/components/chat/home/list-empty";
import { FileOutlineIcon } from "@/components/chat/surfaces/surface-icons";

export function FilesEmpty({ filters }: { readonly filters: FileFilters }) {
  return <ListEmpty icon={<FileOutlineIcon />} {...emptyFilesCopy(filters)} />;
}
