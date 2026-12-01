import {
  ContactId,
  type ContactSummary,
} from "@avazal/schema/contacts/contacts";
import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import type { ComposeSenders } from "@avazal/schema/mail/sending/send-as";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { FixtureState } from "@/components/dev/dev-states";
import { ACCOUNT_ID } from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { fixtureMailbox } from "@/components/dev/mail/fixtures/mail-fixture-page";
import { seedQuery } from "@/components/dev/mail/seed-query";
import { contactsListQuery } from "@/contacts/contacts-queries";
import {
  type ComposeSeed,
  NO_COMPOSE_SEED,
} from "@/mail/compose/compose-seed";
import { composeSendersQuery } from "@/mail/data/mail-queries";

const MB = 1024 * 1024;
const DECK_BYTES = Math.round(3.8 * MB);

export const COMPOSE_EDGE_MAILBOXES: readonly InboxMailbox[] = [
  fixtureMailbox("Live"),
  fixtureMailbox("Live", null, {
    id: "macc_work",
    email: "charlie@northwind.vc",
  }),
  fixtureMailbox("ReauthRequired", null, {
    id: "macc_ops",
    email: "ops@lamb.example",
  }),
];

const COMPOSE_EDGE_SENDERS: ComposeSenders = {
  accountId: ACCOUNT_ID,
  aliases: [
    {
      email: EmailAddress.make("charlie@avazal.com"),
      displayName: "Charlie Lamb",
      isDefault: true,
      isPrimary: true,
      signature: null,
    },
  ],
};

const contact = (
  key: string,
  name: string,
  email: string
): ContactSummary => ({
  id: ContactId.make(`cnt_edge_${key}`),
  name,
  email,
  photoUrl: null,
  company: null,
  title: null,
  strength: "none",
  pinned: false,
  lastInteractionAt: null,
});

const COMPOSE_EDGE_CONTACTS: readonly ContactSummary[] = [
  contact("dana", "Dana Whitfield", "dana@acme.co"),
  contact("daniel", "Daniel Ortiz", "dortiz@seedfund.vc"),
  contact("dara", "Dara Nwosu", "dara@northbeam.vc"),
  contact("maya", "Maya Chen", "maya@northbeam.vc"),
];

const COMPOSE_EDGE_SEED: ComposeSeed = {
  typed: { to: "dana@acme", cc: "", bcc: "" },
  uploads: [
    {
      id: "upload_deck",
      filename: "Q3 board deck.pdf",
      size: DECK_BYTES,
      state: { _tag: "Uploading", progress: 1.2 / 3.8 },
    },
  ],
};

export function useComposeEdgeFixture(state: FixtureState): ComposeSeed {
  const queryClient = useQueryClient();
  const seeded = state === "compose-edge";
  useState(() => {
    if (seeded) {
      seedQuery(
        queryClient,
        composeSendersQuery(undefined).queryKey,
        COMPOSE_EDGE_SENDERS
      );
      seedQuery(
        queryClient,
        contactsListQuery.queryKey,
        COMPOSE_EDGE_CONTACTS
      );
    }
  });
  return seeded ? COMPOSE_EDGE_SEED : NO_COMPOSE_SEED;
}
