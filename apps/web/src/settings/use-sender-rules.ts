import type { SenderOverride } from "@avazal/schema/mail-ai";
import type { SenderRule } from "@avazal/schema/mail-settings";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { putSenderOverride } from "@/mail/mail-api";
import { refreshMail } from "@/mail/mail-queries";
import { senderRuleKey, senderRuleRows } from "@/settings/sender-rules";
import { senderRulesQuery } from "@/settings/settings-queries";

export function useSenderRules() {
  const queryClient = useQueryClient();
  const query = useQuery(senderRulesQuery);
  const [removed, setRemoved] = useState<ReadonlyMap<string, SenderRule>>(
    new Map()
  );
  const write = async (rule: SenderRule, override: SenderOverride | null) => {
    await putSenderOverride(rule.senderEmail, {
      accountId: rule.accountId,
      override,
    });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: senderRulesQuery.queryKey }),
      refreshMail(queryClient),
    ]);
  };
  const remove = async (rule: SenderRule) => {
    await write(rule, null);
    setRemoved((current) => new Map(current).set(senderRuleKey(rule), rule));
  };
  const undo = async (rule: SenderRule) => {
    await write(rule, rule.override);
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
