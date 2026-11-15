import type { SenderOverride } from "@avazal/schema/mail/ai";
import type { SenderRule } from "@avazal/schema/mail/settings";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { putSenderOverride } from "@/mail/api/mail-api";
import { senderRulesQuery } from "@/settings/api/settings-queries";
import { refreshWithMail } from "@/settings/mailboxes/refresh-with-mail";
import { senderRuleKey, senderRuleRows } from "@/settings/senders/sender-rules";

export function useSenderRules() {
  const queryClient = useQueryClient();
  const query = useQuery(senderRulesQuery);
  const [removed, setRemoved] = useState<ReadonlyMap<string, SenderRule>>(
    new Map()
  );
  const write = (rule: SenderRule, override: SenderOverride | null) =>
    putSenderOverride(rule.senderEmail, {
      accountId: rule.accountId,
      override,
    });
  const refresh = () => refreshWithMail(queryClient, senderRulesQuery.queryKey);
  const remove = async (rule: SenderRule) => {
    await write(rule, null);
    setRemoved((current) => new Map(current).set(senderRuleKey(rule), rule));
    await refresh();
  };
  const undo = async (rule: SenderRule) => {
    await write(rule, rule.override);
    await refresh();
    setRemoved((current) => {
      const next = new Map(current);
      next.delete(senderRuleKey(rule));
      return next;
    });
  };
  return {
    query,
    rows: query.data ? senderRuleRows(query.data, removed) : undefined,
    remove,
    undo,
  };
}
