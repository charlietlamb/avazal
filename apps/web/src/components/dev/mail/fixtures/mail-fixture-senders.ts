import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import type { ComposeSenders } from "@avazal/schema/mail/sending/send-as";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ACCOUNT_ID } from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { seedQuery } from "@/components/dev/mail/seed-query";
import { composeSendersQuery } from "@/mail/data/mail-queries";

const FIXTURE_SENDERS: ComposeSenders = {
  accountId: ACCOUNT_ID,
  aliases: [
    {
      email: EmailAddress.make("charlie@avazal.com"),
      displayName: "Charlie Lamb",
      isDefault: false,
      isPrimary: true,
      signature: "Charlie Lamb\nAvazal",
    },
    {
      email: EmailAddress.make("sales@avazal.com"),
      displayName: "Avazal Sales",
      isDefault: true,
      isPrimary: false,
      signature: "Avazal Sales",
    },
    {
      email: EmailAddress.make("charlie@lamb.example"),
      displayName: "",
      isDefault: false,
      isPrimary: false,
      signature: null,
    },
  ],
};

export function useFixtureSenders(seeded: boolean) {
  const queryClient = useQueryClient();
  useState(() => {
    if (seeded) {
      seedQuery(
        queryClient,
        composeSendersQuery(undefined).queryKey,
        FIXTURE_SENDERS
      );
    }
  });
}
