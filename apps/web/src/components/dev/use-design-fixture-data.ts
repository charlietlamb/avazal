import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  DESIGN_COMPOSE,
  DESIGN_CONTACTS,
  DESIGN_SCHEDULED,
  DESIGN_TABS,
  designInbox,
  isDesignState,
} from "@/components/dev/design-preview";
import type { FixtureState } from "@/components/dev/dev-states";
import type { FixtureEdits } from "@/components/dev/mail-fixture-edits";
import { contactsListQuery } from "@/contacts/contacts-api";
import {
  composeListQuery,
  inboxQuery,
  scheduledQuery,
} from "@/mail/mail-queries";
import { TAB_ORDER } from "@/mail/tabs";
import { replaceTabs } from "@/mail/use-thread-tabs";
import { billingQuery } from "@/settings/settings-queries";

const SIDEBAR_VIEWS = [
  { tab: "all" } as const,
  ...TAB_ORDER.map((tab) => ({ tab })),
];

export function useDesignFixtureData(state: FixtureState, edits: FixtureEdits) {
  const queryClient = useQueryClient();
  const design = isDesignState(state);
  const seedInbox = () => {
    for (const view of SIDEBAR_VIEWS) {
      const key = inboxQuery(view).queryKey;
      const inbox = designInbox(
        state === "design-loading" ? "design" : state,
        view,
        edits
      );
      queryClient.setQueryDefaults(key, { enabled: false });
      if (inbox.status === "ready") {
        queryClient.setQueryData(key, inbox.page);
      }
    }
  };
  useEffect(() => {
    if (design) {
      seedInbox();
    }
  });
  useState(() => {
    if (!design) {
      return;
    }
    seedInbox();
    for (const enabled of [true, false]) {
      const key = composeListQuery(enabled).queryKey;
      queryClient.setQueryDefaults(key, { enabled: false });
      queryClient.setQueryData(key, DESIGN_COMPOSE);
    }
    queryClient.setQueryData(scheduledQuery().queryKey, DESIGN_SCHEDULED);
    queryClient.setQueryDefaults(contactsListQuery.queryKey, {
      enabled: false,
    });
    queryClient.setQueryData(contactsListQuery.queryKey, DESIGN_CONTACTS);
    replaceTabs(DESIGN_TABS);
    queryClient.setQueryDefaults(billingQuery.queryKey, { enabled: false });
    queryClient.setQueryData(billingQuery.queryKey, {
      plan: { id: "pro", name: "Pro" },
      usage: [],
    });
  });
}
