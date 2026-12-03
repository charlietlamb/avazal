import type { FileNode } from "@avazal/schema/documents/documents";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import {
  type FileDialog,
  useFileProperties,
} from "@/documents/files/use-file-properties";

const NAME_MAX = 255;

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
    folderOptions,
    form,
    kind,
    node,
    pending,
    save,
    sourceManaged,
  } = useFileProperties({ dialog, nodes, onClose, onSaved });
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <DialogFrame
      initialFocus={() => document.getElementById("name")}
      onClose={close}
      pending={pending}
      width="form"
    >
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>
            {node === null
              ? `New ${kind === "file" ? "document" : "folder"}`
              : "Document properties"}
          </DialogFrame.Title>
        </DialogFrame.Heading>
        <DialogFrame.Close disabled={pending} />
      </DialogFrame.Header>
      <form
        className="contents"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <form.AppField
          name="name"
          validators={{
            onChange: ({ value }) =>
              value.trim().length === 0 ? "Enter a name" : undefined,
          }}
        >
          {(field) => (
            <field.TextField
              autoComplete="off"
              label="Name"
              maxLength={NAME_MAX}
              size="default"
            />
          )}
        </form.AppField>
        <form.AppField name="parentId">
          {(field) => (
            <field.SelectField
              label="Folder"
              options={folderOptions}
              size="default"
            />
          )}
        </form.AppField>
        {sourceManaged ? (
          <DialogFrame.Note>
            Connected documents remain managed by their source.
          </DialogFrame.Note>
        ) : null}
        {save.isError || archive.isError ? (
          <DialogFrame.Failure
            reason="The file may have changed; close and try again."
            title="Couldn't save this change"
          />
        ) : null}
        <button aria-label="Save" className="hidden" type="submit" />
        <form.Subscribe selector={(state) => state.canSubmit}>
          {(canSubmit) => (
            <DialogFooter
              disabled={!canSubmit}
              label="Save"
              onCancel={close}
              onConfirm={submit}
              pending={pending}
              pendingLabel="Saving…"
            >
              {node === null ? null : (
                <Button
                  disabled={pending || !canArchive}
                  onClick={() => archive.mutate()}
                  size="mail"
                  type="button"
                  variant="quiet"
                >
                  Archive
                </Button>
              )}
            </DialogFooter>
          )}
        </form.Subscribe>
      </form>
    </DialogFrame>
  );
}
