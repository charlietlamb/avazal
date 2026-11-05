import { DocumentId, type FileNode } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { FormDialog } from "@avazal/ui/components/dialog/form-dialog";
import { Input } from "@avazal/ui/components/input";
import { useForm } from "@tanstack/react-form";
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
} from "@/documents/documents-api";
import { documentKeys, documentsQuery } from "@/documents/documents-queries";
import { fileAncestors, upsertNode } from "@/documents/file-tree";
import { INLINE_ERRORS } from "@/errors/error-policy";

export type FileDialog =
  | {
      readonly kind: "create";
      readonly type: "file" | "folder";
      readonly parentId: DocumentId | null;
    }
  | { readonly kind: "properties"; readonly node: FileNode };
export function FilePropertiesDialog({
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
  const folders = nodes.filter(
    (item) =>
      item.kind === "folder" &&
      !fileAncestors(nodes, item.id).some(
        (ancestor) => ancestor.id === node?.id
      )
  );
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
  const form = useForm({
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
  return (
    <FormDialog
      onClose={close}
      onSubmit={() => {
        form.handleSubmit();
      }}
      open
      title={
        node === null
          ? `New ${kind === "file" ? "document" : "folder"}`
          : "Document properties"
      }
    >
      <form.Field
        name="name"
        validators={{
          onChange: ({ value }) =>
            value.trim().length === 0 ? "Enter a name" : undefined,
        }}
      >
        {(field) => (
          <label className="grid gap-1.5 text-label" htmlFor="document-name">
            Name
            <Input
              autoFocus
              id="document-name"
              maxLength={255}
              onChange={(event) => field.handleChange(event.target.value)}
              value={field.state.value}
            />
          </label>
        )}
      </form.Field>
      <form.Field name="parentId">
        {(field) => (
          <label className="grid gap-1.5 text-label">
            Folder
            <select
              className="h-8 rounded-control border border-border bg-panel px-2 text-ink"
              onChange={(event) => field.handleChange(event.target.value)}
              value={field.state.value}
            >
              <option value="">Workspace</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {fileAncestors(nodes, folder.id)
                    .map((ancestor) => ancestor.name)
                    .join(" / ")}
                </option>
              ))}
            </select>
          </label>
        )}
      </form.Field>
      {save.isError || archive.isError ? (
        <p className="text-destructive text-xs" role="alert">
          Couldn't save this change. The file may have changed; close and try
          again.
        </p>
      ) : null}
      {sourceManaged ? (
        <p className="text-ink-muted text-xs">
          Connected documents remain managed by their source.
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        {node === null ? null : (
          <Button
            disabled={pending || !canArchive}
            onClick={() => archive.mutate()}
            size="sm"
            variant="quiet"
          >
            Archive
          </Button>
        )}
        <span className="flex-1" />
        <Button disabled={pending} onClick={close} size="sm" variant="quiet">
          Cancel
        </Button>
        <form.Subscribe selector={(state) => state.canSubmit}>
          {(canSubmit) => (
            <Button disabled={pending || !canSubmit} size="sm" type="submit">
              {pending ? "Saving…" : "Save"}
            </Button>
          )}
        </form.Subscribe>
      </div>
    </FormDialog>
  );
}
