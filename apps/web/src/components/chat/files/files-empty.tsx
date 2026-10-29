import { EmptyState } from "@avazal/ui/components/empty-state";
import { emptyFilesCopy } from "@/chat/file-kinds";
import { FileOutlineIcon } from "@/components/chat/surfaces/surface-icons";

export function FilesEmpty({ query }: { readonly query: string }) {
  const copy = emptyFilesCopy(query);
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
