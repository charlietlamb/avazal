import { makeBrandedId, makeId } from "@avazal/ids";
import { Effect } from "effect";
import type { MailAccountStatus } from "../domain/account";
import { MailMessageId } from "../domain/events";
import type { ProviderMessage } from "../ports/mail-provider";

export const isActive = (status: MailAccountStatus) =>
  status._tag !== "ReauthRequired" && status._tag !== "Disconnected";

export const newIdsFor = (headers: readonly ProviderMessage[]) =>
  Effect.forEach(headers, () =>
    Effect.all({
      threadId: makeId("mthr"),
      messageId: makeBrandedId(MailMessageId, "mmsg"),
    })
  );
