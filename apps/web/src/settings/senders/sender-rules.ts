import type { SenderOverride } from "@avazal/schema/mail/ai";
import type { SenderRule } from "@avazal/schema/mail/settings";
import { TABS } from "@/mail/inbox/tabs";

export interface SenderRuleRow {
  readonly key: string;
  readonly removed: boolean;
  readonly rule: SenderRule;
}

export const senderRuleKey = (rule: SenderRule) =>
  `${rule.accountId}:${rule.senderEmail}`;

export const senderRuleRows = (
  saved: readonly SenderRule[],
  removed: ReadonlyMap<string, SenderRule>
): readonly SenderRuleRow[] => {
  const live = saved.map((rule) => ({
    key: senderRuleKey(rule),
    removed: false,
    rule,
  }));
  const liveKeys = new Set(live.map((row) => row.key));
  const gone = [...removed]
    .filter(([key]) => !liveKeys.has(key))
    .map(([key, rule]) => ({ key, removed: true, rule }));
  return [...live, ...gone].sort(
    (left, right) =>
      right.rule.updatedAt.getTime() - left.rule.updatedAt.getTime() ||
      left.rule.senderEmail.localeCompare(right.rule.senderEmail)
  );
};

export const overrideLabel = (override: SenderOverride) =>
  override._tag === "SkipInbox"
    ? "Skips the inbox"
    : `Always sorted into ${TABS[override.tab].label}`;
