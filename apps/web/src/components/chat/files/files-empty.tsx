import { EmptyState } from "@avazal/ui/components/empty-state";
import { emptyFilesCopy, type FileFilters } from "@/chat/file-kinds";
import { FileOutlineIcon } from "@/components/chat/surfaces/surface-icons";

export function FilesEmpty({ filters }: { readonly filters: FileFilters }) {
  const copy = emptyFilesCopy(filters);
  return (
    <EmptyState variant="list">
      <EmptyState.Icon>
        <FileOutlineIcon />
      </EmptyState.Icon>
      <EmptyState.Content>
        <EmptyState.Title>{copy.title}</EmptyState.Title>
        <EmptyState.Description>{copy.description}</EmptyState.Description>
      </EmptyState.Content>
    </EmptyState>
  );
}
