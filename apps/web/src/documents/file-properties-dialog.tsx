import type { FileNode } from "@avazal/schema/documents";
import { Button } from "@avazal/ui/components/button";
import { FormDialog } from "@avazal/ui/components/dialog/form-dialog";
import { Input } from "@avazal/ui/components/input";
import { fileAncestors } from "@/documents/file-tree";
import {
  type FileDialog,
  useFileProperties,
} from "@/documents/use-file-properties";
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
  const {
    archive,
    canArchive,
    close,
    folders,
    form,
    kind,
    node,
    pending,
    save,
    sourceManaged,
  } = useFileProperties({ dialog, nodes, onClose, onSaved });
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
