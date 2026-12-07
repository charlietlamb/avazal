import type { MemberStatus } from "@avazal/schema/chat/chat";
import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { TableToolbar } from "@avazal/ui/components/table-toolbar/table-toolbar";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { FIELD_SURFACE } from "@avazal/ui/lib/field";
import { MENU_HINT, MENU_ITEM } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { failureReason } from "@/chat/composer/sending/send-failure";
import {
  CLEAR_AFTER,
  CLEAR_AFTER_LABEL,
  type ClearAfter,
  DEFAULT_STATUS_EMOJI,
  STATUS_PRESETS,
  STATUS_TEXT_MAX,
  statusExpiresAt,
} from "@/chat/status/status-presets";
import { FIELD_LABEL } from "@/components/chat/field-styles";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/shell/chat-context";
import { ClearAfterLabel } from "@/components/chat/status/clear-after-label";
import { StatusEmoji } from "@/components/chat/status/status-emoji";
import { useStatusMutation } from "@/components/chat/status/use-status-actions";
import { browserTimeZone } from "@/lib/browser-time-zone";

interface StatusDraft {
  readonly clearAfter: ClearAfter | null;
  readonly emoji: string;
  readonly text: string;
}

export function StatusForm({
  onClose,
  status,
}: {
  readonly onClose: () => void;
  readonly status: MemberStatus | null;
}) {
  const { now, workspaceName } = useChatDirectory();
  const service = useServiceLabel() ?? "Slack";
  const save = useStatusMutation("inline");
  const initial: StatusDraft = {
    clearAfter: status?.expiresAt ? null : "never",
    emoji: status?.emoji ?? DEFAULT_STATUS_EMOJI,
    text: status?.text ?? "",
  };
  const form = useAppForm({
    defaultValues: initial,
    onSubmit: async ({ value }) => {
      if (save.isPending) {
        return;
      }
      const text = value.text.trim();
      await save.mutateAsync(
        text === ""
          ? null
          : {
              emoji: value.emoji,
              text,
              expiresAt:
                value.clearAfter === null
                  ? (status?.expiresAt ?? null)
                  : statusExpiresAt(value.clearAfter, now, browserTimeZone()),
            }
      );
      onClose();
    },
  });
  const text = useStore(form.store, (state) => state.values.text);
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <DialogPanel
      description={workspaceName === null ? undefined : `For ${workspaceName}`}
      onClose={onClose}
      pending={save.isPending}
      title="Set a status"
      width="form"
    >
      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div
          className={cn(FIELD_SURFACE, "flex h-9 items-center gap-2 px-1.5")}
        >
          <form.Field name="emoji">
            {(field) => (
              <StatusEmoji
                onChange={field.handleChange}
                value={field.state.value}
              />
            )}
          </form.Field>
          <form.Field name="text">
            {(field) => (
              <input
                aria-label="Status"
                autoFocus
                className="min-w-0 flex-1 bg-transparent text-ink text-label outline-none placeholder:text-ink-subtle"
                maxLength={STATUS_TEXT_MAX}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="What's your status?"
                value={field.state.value}
              />
            )}
          </form.Field>
          {text === "" ? null : (
            <button
              aria-label="Clear status text"
              className="size-6 text-ink-faint"
              onClick={() => form.setFieldValue("text", "")}
              type="button"
            >
              ×
            </button>
          )}
        </div>
        {text === "" ? (
          <div className="flex flex-col">
            <span className="pb-1 text-ink-subtle text-xs">Suggestions</span>
            {STATUS_PRESETS.map((preset) => (
              <button
                className={MENU_ITEM}
                key={preset.text}
                onClick={() => {
                  form.setFieldValue("emoji", preset.emoji);
                  form.setFieldValue("text", preset.text);
                  form.setFieldValue("clearAfter", preset.clearAfter);
                }}
                type="button"
              >
                <span className="w-4 shrink-0">
                  {shortcodeText(preset.emoji)}
                </span>
                <span className="flex-1">{preset.text}</span>
                <span className={MENU_HINT}>
                  {CLEAR_AFTER_LABEL[preset.clearAfter]}
                </span>
              </button>
            ))}
          </div>
        ) : null}
        <form.Field name="clearAfter">
          {(field) => (
            <div className="flex flex-col gap-1.5">
              <span className={FIELD_LABEL}>Clear after</span>
              <TableToolbar.Choice<ClearAfter | null>
                className={cn(
                  FIELD_SURFACE,
                  "flex h-8 w-full items-center justify-between px-2.5 text-ink text-label"
                )}
                label="Clear after"
                onChange={field.handleChange}
                options={CLEAR_AFTER.map((value) => ({
                  value,
                  label: CLEAR_AFTER_LABEL[value],
                }))}
                value={field.state.value}
              >
                <ClearAfterLabel
                  clearAfter={field.state.value}
                  current={status?.expiresAt ?? null}
                />
              </TableToolbar.Choice>
            </div>
          )}
        </form.Field>
        {save.isError ? (
          <DialogFrame.Failure
            reason={failureReason(save.error, service)}
            title="Couldn't update your status"
          />
        ) : null}
        <DialogFooter
          label="Save"
          onCancel={onClose}
          onConfirm={submit}
          pending={save.isPending}
          pendingLabel="Saving…"
        >
          {status?.text ? (
            <Button
              disabled={save.isPending}
              onClick={() => {
                save
                  .mutateAsync(null)
                  .then(onClose)
                  .catch(() => undefined);
              }}
              size="mail"
              type="button"
              variant="quiet"
            >
              Clear status
            </Button>
          ) : null}
        </DialogFooter>
      </form>
    </DialogPanel>
  );
}
