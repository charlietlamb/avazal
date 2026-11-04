import { makeBrandedId, makeId } from "@avazal/ids";
import { Effect } from "effect";
import { MailMessageId } from "../domain/events";
import type { ProviderMessage } from "../ports/mail-provider";

export const newIdsFor = (headers: readonly ProviderMessage[]) =>
  Effect.forEach(headers, () =>
    Effect.all({
      threadId: makeId("mthr"),
      messageId: makeBrandedId(MailMessageId, "mmsg"),
    })
  );
