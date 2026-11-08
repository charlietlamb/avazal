import { DocumentId, type FileNode } from "@avazal/schema/documents/documents";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Schema } from "effect";
import {
  archiveDocument,
  createDocument,
  fetchDocument,
  moveDocument,
} from "@/documents/api/documents-api";
import {
  documentKeys,
  documentsQuery,
} from "@/documents/api/documents-queries";
import { fileAncestors, upsertNode } from "@/documents/files/file-tree";
import { INLINE_ERRORS } from "@/errors/error-policy";

export type FileDialog =
  | {
      readonly kind: "create";
      readonly type: "file" | "folder";
      readonly parentId: DocumentId | null;
    }
  | { readonly kind: "properties"; readonly node: FileNode };

export function useFileProperties({
  dialog,
  nodes,
  onClose,
  onSaved,
}: {
  readonly dialog: FileDialog;
  readonly nodes: readonly FileNode[];
  readonly onClose: () => void;
  readonly onSaved: (node: FileNode | null) => void;
}) {
  const queryClient = useQueryClient();
  const node = dialog.kind === "properties" ? dialog.node : null;
  const kind = dialog.kind === "create" ? dialog.type : dialog.node.kind;
  const document = useQuery({
    queryKey: node === null ? documentKeys.all : documentKeys.detail(node.id),
    queryFn:
      node?.kind === "file"
        ? ({ signal }) => fetchDocument(node.id, signal)
        : skipToken,
    meta: INLINE_ERRORS,
  });
  const sourceManaged = Boolean(document.data?.source);
  const canArchive =
    node?.kind === "folder" ||
    (document.isSuccess && document.data.source === null);
  const folderOptions = [
    { value: "", label: "Workspace" },
    ...nodes
      .filter(
        (item) =>
          item.kind === "folder" &&
          !fileAncestors(nodes, item.id).some(
            (ancestor) => ancestor.id === node?.id
          )
      )
      .map((folder) => ({
        value: folder.id,
        label: fileAncestors(nodes, folder.id)
          .map((ancestor) => ancestor.name)
          .join(" / "),
      })),
  ];
  const done = (result: FileNode | null) => {
    if (result !== null) {
      queryClient.setQueryData<readonly FileNode[]>(
        documentsQuery().queryKey,
        (current) => upsertNode(current ?? [], result)
      );
    }
    queryClient.invalidateQueries({ queryKey: documentKeys.all });
    onSaved(result);
    onClose();
  };
  const save = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (value: { name: string; parentId: string }) => {
      const parentId =
        value.parentId === ""
          ? null
          : Schema.decodeUnknownSync(DocumentId)(value.parentId);
      return node === null
        ? createDocument({
            name: value.name.trim(),
            parentId,
            kind,
            markdown: kind === "file" ? `# ${value.name.trim()}\n` : undefined,
          })
        : moveDocument({
            id: node.id,
            name: value.name.trim(),
            parentId,
            expectedVersion: node.version,
          });
    },
    onSuccess: done,
  });
  const archive = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: async () => {
      if (node !== null) {
        await archiveDocument(node.id, node.version);
      }
    },
    onSuccess: () => done(null),
  });
  const form = useAppForm({
    defaultValues: {
      name: node?.name ?? "",
      parentId:
        (dialog.kind === "create" ? dialog.parentId : dialog.node.parentId) ??
        "",
    },
    onSubmit: ({ value }) => {
      save.mutate(value);
    },
  });
  const pending = save.isPending || archive.isPending;
  const close = () => {
    if (!pending) {
      onClose();
    }
  };
  return {
    archive,
    canArchive,
    close,
    folderOptions,
    form,
    kind,
    node,
    pending,
    save,
    sourceManaged,
  };
}
