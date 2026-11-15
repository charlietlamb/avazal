import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import {
  SenderRuleLine,
  SenderRuleRowView,
} from "@/components/settings/senders/sender-rule-row";
import { useSenderRules } from "@/settings/senders/use-sender-rules";

const PLACEHOLDER_SENDERS = [
  "updates@example.com",
  "news@example.com",
  "team@example.com",
];

function SendersPlaceholder() {
  return (
    <SettingsCard>
      {PLACEHOLDER_SENDERS.map((email) => (
        <SenderRuleLine
          action={
            <Button size="mail" variant="line">
              Remove
            </Button>
          }
          description="Always sorted into Other"
          email={email}
          key={email}
        />
      ))}
    </SettingsCard>
  );
}

export function SendersSection() {
  const { query, rows, remove, undo } = useSenderRules();
  const mailboxes = new Set(query.data?.map((rule) => rule.accountId));
  return (
    <SettingsSection
      description="Senders you've told Avazal to always sort, or keep out of the inbox."
      section="senders"
    >
      <SettingsQueryState
        noun="sender rules"
        placeholder={<SendersPlaceholder />}
        query={{ ...query, data: rows }}
      >
        {(loaded) =>
          loaded.length === 0 ? (
            <EmptyState variant="boxed">
              <EmptyState.Content>
                <EmptyState.Title>No sender rules</EmptyState.Title>
                <EmptyState.Description>
                  Open a thread and use its tab menu to always sort a sender, or
                  skip their mail.
                </EmptyState.Description>
              </EmptyState.Content>
            </EmptyState>
          ) : (
            <SettingsCard>
              {loaded.map((row) => (
                <SenderRuleRowView
                  key={row.key}
                  onRemove={() => remove(row.rule)}
                  onUndo={() => undo(row.rule)}
                  row={row}
                  showMailbox={mailboxes.size > 1}
                />
              ))}
            </SettingsCard>
          )
        }
      </SettingsQueryState>
    </SettingsSection>
  );
}
