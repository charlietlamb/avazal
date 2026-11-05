import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { designInbox, isDesignState } from "@/components/dev/design-preview";
import {
  DESIGN_COMPOSE,
  DESIGN_CONTACTS,
  DESIGN_DEVICE_SESSIONS,
  DESIGN_SCHEDULED,
  DESIGN_TABS,
} from "@/components/dev/design-side-data";
import type { FixtureState } from "@/components/dev/dev-states";
import type { FixtureEdits } from "@/components/dev/mail-fixture-edits";
import { seedQuery } from "@/components/dev/seed-query";
import { contactsListQuery } from "@/contacts/contacts-queries";
import { DEVICE_SESSIONS_KEY } from "@/lib/use-device-accounts";
import { FOLDER_ORDER } from "@/mail/folders";
import {
  composeListQuery,
  inboxQuery,
  scheduledQuery,
} from "@/mail/mail-queries";
import type { MailView } from "@/mail/mail-view";
import { TAB_ORDER } from "@/mail/tabs";
import { billingQuery } from "@/settings/settings-queries";
import { previewTabs } from "@/tabs/tab-store";

const SIDEBAR_VIEWS: readonly MailView[] = [
  { tab: "all" },
  ...TAB_ORDER.map((tab) => ({ tab })),
  ...FOLDER_ORDER.map((folder) => ({ folder })),
];

const seedInbox = (
  queryClient: QueryClient,
  state: FixtureState,
  edits: FixtureEdits
) => {
  for (const view of SIDEBAR_VIEWS) {
    const inbox = designInbox(
      state === "design-loading" ? "design" : state,
      view,
      edits
    );
    seedQuery(
      queryClient,
      inboxQuery(view).queryKey,
      inbox.status === "ready" ? inbox.page : undefined
    );
  }
};

export function useDesignFixtureData(state: FixtureState, edits: FixtureEdits) {
  const queryClient = useQueryClient();
  const design = isDesignState(state);
  useEffect(() => {
    if (design) {
      seedInbox(queryClient, state, edits);
    }
  }, [design, edits, queryClient, state]);
  useState(() => {
    if (!design) {
      return;
    }
    seedInbox(queryClient, state, edits);
    for (const enabled of [true, false]) {
      const key = composeListQuery(enabled).queryKey;
      seedQuery(queryClient, key, DESIGN_COMPOSE, {
        staleTime: Number.POSITIVE_INFINITY,
      });
    }
    seedQuery(queryClient, scheduledQuery().queryKey, DESIGN_SCHEDULED);
    seedQuery(queryClient, contactsListQuery.queryKey, DESIGN_CONTACTS);
    previewTabs(DESIGN_TABS);
    seedQuery(queryClient, DEVICE_SESSIONS_KEY, DESIGN_DEVICE_SESSIONS);
    seedQuery(queryClient, billingQuery.queryKey, {
      plan: { id: "pro", name: "Pro" },
      usage: [],
    });
  });
}
