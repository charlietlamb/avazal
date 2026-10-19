import { SenderRuleRowView } from "@/components/settings/senders/sender-rule-row";
import { SettingsList } from "@/components/settings/settings-list";
import { SettingsQueryState } from "@/components/settings/settings-query-state";
import { SettingsSection } from "@/components/settings/settings-section";
import { useSenderRules } from "@/settings/use-sender-rules";

export function SendersSection() {
  const { query, rows, remove, undo } = useSenderRules();
  const mailboxes = new Set(query.data?.map((rule) => rule.accountId));
  return (
    <SettingsSection
      description="Senders you've told Avazal to always sort somewhere, or keep out of the inbox."
      section="senders"
    >
      <SettingsQueryState
        noun="sender rules"
        query={{ ...query, data: rows }}
        rows={3}
      >
        {(loaded) =>
          loaded.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 rounded-[10px] border border-border border-dashed px-6 py-10 text-center">
              <p className="font-medium text-[13px] text-ink leading-5">
                No sender rules
              </p>
              <p className="max-w-xs text-ink-muted text-xs leading-4">
                Open a thread and use its tab menu to always sort a sender, or
                skip their mail.
              </p>
            </div>
          ) : (
            <SettingsList>
              {loaded.map((row) => (
                <SenderRuleRowView
                  key={row.key}
                  onRemove={() => remove(row.rule)}
                  onUndo={() => undo(row.rule)}
                  row={row}
                  showMailbox={mailboxes.size > 1}
                />
              ))}
            </SettingsList>
          )
        }
      </SettingsQueryState>
    </SettingsSection>
  );
}
