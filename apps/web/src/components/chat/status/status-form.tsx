import type { MemberStatus } from "@avazal/schema/chat";
import { Button } from "@avazal/ui/components/button";
import { DialogFrame } from "@avazal/ui/components/dialog-frame";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { MENU_HINT, MENU_ITEM } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { failureReason } from "@/chat/composer/send-failure";
import { shortcodeText } from "@/chat/emoji";
import { FIELD, FIELD_LABEL } from "@/components/chat/channels/field-styles";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/chat-context";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { FilterMenu } from "@/components/chat/home/filter-menu";
import { ClearAfterLabel } from "@/components/chat/status/clear-after-label";
import { StatusEmoji } from "@/components/chat/status/status-emoji";
import {
  CLEAR_AFTER,
  CLEAR_AFTER_LABEL,
  type ClearAfter,
  DEFAULT_STATUS_EMOJI,
  STATUS_PRESETS,
  STATUS_TEXT_MAX,
  statusExpiresAt,
} from "@/components/chat/status/status-presets";
import { useStatusActions } from "@/components/chat/status/use-status-actions";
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
  const actions = useStatusActions();
  const initial: StatusDraft = {
    clearAfter: status?.expiresAt ? null : "never",
    emoji: status?.emoji ?? DEFAULT_STATUS_EMOJI,
    text: status?.text ?? "",
  };
  const form = useAppForm({
    defaultValues: initial,
    onSubmit: async ({ value }) => {
      if (actions.status.isPending) {
        return;
      }
      const text = value.text.trim();
      await actions.status.mutateAsync(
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
    <ChatDialog
      description={workspaceName === null ? undefined : `For ${workspaceName}`}
      onClose={onClose}
      open
      pending={actions.status.isPending}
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
        <div className={cn(FIELD, "flex h-9 items-center gap-2 px-1.5")}>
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
              <FilterMenu<ClearAfter | null>
                label="Clear after"
                onChange={field.handleChange}
                options={CLEAR_AFTER.map((value) => ({
                  value,
                  label: CLEAR_AFTER_LABEL[value],
                }))}
                trigger={cn(
                  FIELD,
                  "flex h-8 w-full items-center justify-between px-2.5 text-ink text-label"
                )}
                value={field.state.value}
              >
                <ClearAfterLabel
                  clearAfter={field.state.value}
                  current={status?.expiresAt ?? null}
                />
              </FilterMenu>
            </div>
          )}
        </form.Field>
        {actions.status.isError ? (
          <DialogFrame.Failure
            reason={failureReason(actions.status.error, service)}
            title="Couldn't update your status"
          />
        ) : null}
        <DialogFooter
          label="Save"
          onCancel={onClose}
          onConfirm={submit}
          pending={actions.status.isPending}
          pendingLabel="Saving…"
        >
          {status?.text ? (
            <Button
              disabled={actions.status.isPending}
              onClick={() => {
                actions.status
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
    </ChatDialog>
  );
}
