import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  DESIGN_COMPOSE,
  DESIGN_CONTACTS,
  DESIGN_DEVICE_SESSIONS,
  DESIGN_SCHEDULED,
  DESIGN_TABS,
  designInbox,
  isDesignState,
} from "@/components/dev/design-preview";
import type { FixtureState } from "@/components/dev/dev-states";
import type { FixtureEdits } from "@/components/dev/mail-fixture-edits";
import { contactsListQuery } from "@/contacts/contacts-api";
import { DEVICE_SESSIONS_KEY } from "@/lib/use-device-accounts";
import { FOLDER_ORDER } from "@/mail/folders";
import {
  composeListQuery,
  inboxQuery,
  scheduledQuery,
} from "@/mail/mail-queries";
import type { MailView } from "@/mail/mail-view";
import { TAB_ORDER } from "@/mail/tabs";
import { replaceTabs } from "@/mail/use-thread-tabs";
import { billingQuery } from "@/settings/settings-queries";

const SIDEBAR_VIEWS: readonly MailView[] = [
  { tab: "all" },
  ...TAB_ORDER.map((tab) => ({ tab })),
  ...FOLDER_ORDER.map((folder) => ({ folder })),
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
      queryClient.setQueryDefaults(key, {
        enabled: false,
        staleTime: Number.POSITIVE_INFINITY,
      });
      queryClient.setQueryData(key, DESIGN_COMPOSE);
    }
    queryClient.setQueryData(scheduledQuery().queryKey, DESIGN_SCHEDULED);
    queryClient.setQueryDefaults(contactsListQuery.queryKey, {
      enabled: false,
    });
    queryClient.setQueryData(contactsListQuery.queryKey, DESIGN_CONTACTS);
    replaceTabs(DESIGN_TABS);
    queryClient.setQueryDefaults(DEVICE_SESSIONS_KEY, { enabled: false });
    queryClient.setQueryData(DEVICE_SESSIONS_KEY, DESIGN_DEVICE_SESSIONS);
    queryClient.setQueryDefaults(billingQuery.queryKey, { enabled: false });
    queryClient.setQueryData(billingQuery.queryKey, {
      plan: { id: "pro", name: "Pro" },
      usage: [],
    });
  });
}
