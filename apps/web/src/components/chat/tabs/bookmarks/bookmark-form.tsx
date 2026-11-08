import type { BookmarkRequest } from "@avazal/schema/chat/surfaces";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { bookmarkRequest } from "@/chat/saved/bookmark-cache";
import type { BookmarkDialog as DialogState } from "@/chat/surfaces/surfaces-ui";
import { BookmarkField } from "@/components/chat/tabs/bookmarks/bookmark-field";

export function BookmarkForm({
  dialog,
  onClose,
  onSave,
}: {
  readonly dialog: DialogState;
  readonly onClose: () => void;
  readonly onSave: (request: BookmarkRequest) => void;
}) {
  const initial = dialog.kind === "edit" ? dialog.bookmark : null;
  const form = useAppForm({
    defaultValues: { title: initial?.title ?? "", url: initial?.url ?? "" },
    onSubmit: ({ value }) => {
      const request = bookmarkRequest(value.title, value.url);
      if (request !== null) {
        onSave(request);
        onClose();
      }
    },
  });
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <form.Field name="url">
        {(field) => (
          <BookmarkField
            autoFocus={initial === null}
            id="bookmark-url"
            label="Link"
            onChange={field.handleChange}
            placeholder="https://"
            value={field.state.value}
          />
        )}
      </form.Field>
      <form.Field name="title">
        {(field) => (
          <BookmarkField
            autoFocus={initial !== null}
            id="bookmark-title"
            label="Name"
            onChange={field.handleChange}
            placeholder="Shown in the bar"
            value={field.state.value}
          />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.values}>
        {(values) => {
          const valid = bookmarkRequest(values.title, values.url) !== null;
          return (
            <DialogFooter
              disabled={!valid}
              label={initial === null ? "Add" : "Save"}
              onCancel={onClose}
              onConfirm={submit}
            >
              {values.url.trim() === "" || valid
                ? "Everyone in the channel sees it."
                : "Use a web link that starts with https://"}
            </DialogFooter>
          );
        }}
      </form.Subscribe>
    </form>
  );
}
