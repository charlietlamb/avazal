import { makeBrandedId, makeId } from "@avazal/ids";
import { MailMessageId } from "@avazal/schema/mail-events";
import { Effect } from "effect";
import type { ProviderMessage } from "../ports/mail-provider";

export const newIdsFor = (headers: readonly ProviderMessage[]) =>
  Effect.forEach(headers, () =>
    Effect.all({
      threadId: makeId("mthr"),
      messageId: makeBrandedId(MailMessageId, "mmsg"),
    })
  );
