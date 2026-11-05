import { ConnectCommand } from "@avazal/schema/chat-connect";
import { Checkbox } from "@avazal/ui/components/checkbox";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { Schema } from "effect";
import {
  FIELD,
  FIELD_INPUT,
  FIELD_LABEL,
} from "@/components/chat/channels/field-styles";

const labels = {
  Invite: "Send invitation",
  Accept: "Accept invitation",
  Approve: "Approve invitation",
  Decline: "Decline invitation",
} as const;
export function ConnectInviteReview({
  command,
  summary,
  disabled,
  pending,
  onBack,
  onConfirm,
}: {
  readonly command: ConnectCommand;
  readonly summary: string;
  readonly disabled: boolean;
  readonly pending: boolean;
  readonly onBack: () => void;
  readonly onConfirm: (command: ConnectCommand) => void;
}) {
  const form = useAppForm({
    defaultValues: {
      name: command._tag === "Accept" ? command.channelName : "",
      private: command._tag === "Accept" && command.isPrivate,
    },
    onSubmit: ({ value }) => {
      const next =
        command._tag === "Accept"
          ? { ...command, channelName: value.name, isPrivate: value.private }
          : command;
      if (!(disabled || pending) && Schema.is(ConnectCommand)(next)) {
        onConfirm(next);
      }
    },
  });
  const valid = useStore(
    form.store,
    (state) =>
      command._tag !== "Accept" ||
      Schema.is(ConnectCommand)({
        ...command,
        channelName: state.values.name,
        isPrivate: state.values.private,
      })
  );
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit().catch(() => undefined);
      }}
    >
      <p className="break-words rounded-control border border-border p-3 text-ink text-label">
        {summary}
      </p>
      {command._tag === "Accept" ? (
        <>
          <form.Field name="name">
            {(field) => (
              <div className="flex flex-col gap-1.5">
                <label className={FIELD_LABEL} htmlFor="accept-channel">
                  Channel name in this workspace
                </label>
                <div className={cn(FIELD, "flex h-9 items-center px-3")}>
                  <input
                    className={cn(FIELD_INPUT, "h-full")}
                    disabled={disabled || pending}
                    id="accept-channel"
                    maxLength={80}
                    onChange={(event) => field.handleChange(event.target.value)}
                    pattern="[a-z0-9_-]{1,80}"
                    required
                    value={field.state.value}
                  />
                </div>
              </div>
            )}
          </form.Field>
          <form.Field name="private">
            {(field) => (
              <label
                className="flex items-center gap-2 text-label"
                htmlFor="accept-private"
              >
                <Checkbox
                  checked={field.state.value}
                  disabled={disabled || pending}
                  id="accept-private"
                  onCheckedChange={(checked) =>
                    field.handleChange(checked === true)
                  }
                />
                Make private
              </label>
            )}
          </form.Field>
          <p className="text-ink-subtle text-xs">
            Accepting may still require administrator approval. No Slack trial
            will be started.
          </p>
        </>
      ) : null}
      {command._tag === "Invite" ? (
        <p className="text-ink-subtle text-xs">
          Confirm the recipient, channel and permission above. Channel history
          becomes visible after approval.
        </p>
      ) : null}
      <DialogFooter
        disabled={disabled || !valid}
        label={labels[command._tag]}
        onCancel={onBack}
        onConfirm={() => {
          form.handleSubmit().catch(() => undefined);
        }}
        pending={pending}
        pendingLabel="Sending…"
      />
    </form>
  );
}
