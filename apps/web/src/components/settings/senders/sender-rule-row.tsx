import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { INLINE_ERRORS } from "@/errors/error-policy";
import {
  overrideLabel,
  type SenderRuleRow,
} from "@/settings/senders/sender-rules";

export function SenderRuleLine({
  action,
  description,
  dimmed = false,
  email,
}: {
  readonly action: ReactNode;
  readonly description: ReactNode;
  readonly dimmed?: boolean;
  readonly email: string;
}) {
  return (
    <List.Row>
      <ContactAvatar
        className={cn("size-7.5", dimmed && "opacity-50")}
        email={email}
        name={email}
        size={28}
      />
      <List.Content>
        <List.Title>
          <span className={cn(dimmed && "text-ink-faint")}>{email}</span>
        </List.Title>
        <List.Description>{description}</List.Description>
      </List.Content>
      <SettingsLane kind="action">
        <span className="flex min-h-10 items-center">{action}</span>
      </SettingsLane>
    </List.Row>
  );
}

export function SenderRuleRowView({
  onRemove,
  onUndo,
  row,
  showMailbox,
}: {
  readonly onRemove: () => Promise<unknown>;
  readonly onUndo: () => Promise<unknown>;
  readonly row: SenderRuleRow;
  readonly showMailbox: boolean;
}) {
  const mutation = useMutation({
    mutationFn: () => (row.removed ? onUndo() : onRemove()),
    meta: INLINE_ERRORS,
  });
  const { rule } = row;
  const effect = row.removed ? "Removed" : overrideLabel(rule.override);
  const mailbox =
    showMailbox && rule.mailboxEmail ? ` · ${rule.mailboxEmail}` : "";
  return (
    <SenderRuleLine
      action={
        <Button
          disabled={mutation.isPending}
          onClick={() => mutation.mutate()}
          size="mail"
          variant={row.removed ? "quiet" : "line"}
        >
          {row.removed ? "Undo" : "Remove"}
        </Button>
      }
      description={
        <>
          {effect}
          {mailbox}
          {mutation.isError ? (
            <span className="block text-destructive" role="alert">
              Couldn't save. Try again.
            </span>
          ) : null}
        </>
      }
      dimmed={row.removed}
      email={rule.senderEmail}
    />
  );
}
