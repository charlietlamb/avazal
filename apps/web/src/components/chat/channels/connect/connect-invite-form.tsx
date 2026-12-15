import type { Conversation } from "@avazal/schema/chat/chat";
import { ConnectCommand } from "@avazal/schema/chat/connections/connect";
import { Button } from "@avazal/ui/components/buttons/button";
import { LabelledField } from "@avazal/ui/components/form/labelled-field";
import { Checkbox } from "@avazal/ui/components/inputs/checkbox";
import { Input } from "@avazal/ui/components/inputs/input";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { Schema } from "effect";
import { ChatDialogForm } from "@/components/chat/chat-dialog-form";
import { FIELD_LABEL } from "@/components/chat/field-styles";
import { OptionSelect } from "@/components/settings/forms/option-select";

export function ConnectInviteForm({
  channels,
  onReview,
}: {
  readonly channels: readonly Conversation[];
  readonly onReview: (command: ConnectCommand, summary: string) => void;
}) {
  const names = new Map(
    channels.map((channel) => [String(channel.id), channel.name ?? ""])
  );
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
    <ChatDialogForm
      className="flex flex-col gap-4"
      onSubmit={() => form.handleSubmit().catch(() => undefined)}
    >
      <form.Field name="email">
        {(field) => (
          <LabelledField htmlFor="connect-email" label="Invite by email">
            <Input
              id="connect-email"
              maxLength={254}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder="person@partner.com"
              required
              type="email"
              value={field.state.value}
            />
          </LabelledField>
        )}
      </form.Field>
      <form.Field name="channel">
        {(field) => (
          <div className="flex flex-col gap-1.5">
            <span className={FIELD_LABEL}>Channel</span>
            <OptionSelect
              className="h-9 w-full"
              label={(id) => `#${names.get(id) ?? ""}`}
              name="Channel"
              onChange={field.handleChange}
              options={[...names.keys()]}
              value={field.state.value}
            />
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
    </ChatDialogForm>
  );
}
