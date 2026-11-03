import type { Conversation } from "@avazal/schema/chat";
import { ConnectCommand } from "@avazal/schema/chat-connect";
import { Button } from "@avazal/ui/components/button";
import { Checkbox } from "@avazal/ui/components/checkbox";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { cn } from "@avazal/ui/lib/utils";
import { Schema } from "effect";
import { FIELD, FIELD_INPUT, FIELD_LABEL } from "./field-styles";

export function ConnectInviteForm({
  channels,
  onReview,
}: {
  readonly channels: readonly Conversation[];
  readonly onReview: (command: ConnectCommand, summary: string) => void;
}) {
  const form = useAppForm({
    defaultValues: {
      email: "",
      channel: String(channels[0]?.id ?? ""),
      limited: true,
    },
    onSubmit: ({ value }) => {
      const channel = channels.find((item) => item.id === value.channel);
      if (!channel) {
        return;
      }
      const command = {
        _tag: "Invite",
        channelId: channel.externalId,
        recipient: { _tag: "Email", email: value.email.trim() },
        externalLimited: value.limited,
      };
      if (Schema.is(ConnectCommand)(command)) {
        onReview(
          command,
          `${value.email.trim()} → #${channel.name} · ${value.limited ? "Can post only" : "Can post and invite"}`
        );
      }
    },
  });
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit().catch(() => undefined);
      }}
    >
      <form.Field name="email">
        {(field) => (
          <div className="flex flex-col gap-1.5">
            <label className={FIELD_LABEL} htmlFor="connect-email">
              Invite by email
            </label>
            <div className={cn(FIELD, "flex h-9 items-center px-3")}>
              <input
                className={cn(FIELD_INPUT, "h-full")}
                id="connect-email"
                maxLength={254}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="person@partner.com"
                required
                type="email"
                value={field.state.value}
              />
            </div>
          </div>
        )}
      </form.Field>
      <form.Field name="channel">
        {(field) => (
          <div className="flex flex-col gap-1.5">
            <label className={FIELD_LABEL} htmlFor="connect-channel">
              Channel
            </label>
            <div className={cn(FIELD, "flex h-9 items-center px-3")}>
              <select
                className={cn(FIELD_INPUT, "h-full")}
                id="connect-channel"
                onChange={(event) => field.handleChange(event.target.value)}
                required
                value={field.state.value}
              >
                {channels.map((channel) => (
                  <option key={channel.id} value={channel.id}>
                    #{channel.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </form.Field>
      <form.Field name="limited">
        {(field) => (
          <label
            className="flex items-center gap-2 text-label"
            htmlFor="connect-limited"
          >
            <Checkbox
              checked={field.state.value}
              id="connect-limited"
              onCheckedChange={(checked) =>
                field.handleChange(checked === true)
              }
            />
            Allow posting only
          </label>
        )}
      </form.Field>
      <p className="text-ink-subtle text-xs">
        The selected channel’s history will be shared when the connection is
        approved.
      </p>
      <Button
        disabled={channels.length === 0}
        size="mail"
        type="submit"
        variant="brand"
      >
        Review invitation
      </Button>
    </form>
  );
}
