import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { emptyFilesCopy } from "@/chat/media/file-kinds";
import { FileOutlineIcon } from "@/components/chat/surfaces/surface-icons";

export function FilesEmpty({
  query,
  variant = "list",
}: {
  readonly query: string;
  readonly variant?: "list" | "surface";
}) {
  const copy = emptyFilesCopy(query);
  return (
    <EmptyState variant={variant}>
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
