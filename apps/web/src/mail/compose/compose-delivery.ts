import { isNotFound } from "@/lib/network/api";
import { sendComposeDraft } from "@/mail/api/compose-api";
import type {
  ComposeInput,
  makeComposeSaver,
} from "@/mail/compose/compose-saver";
import { sendTracker } from "@/mail/sending/send-tracker";
import { composeSend } from "@/mail/sending/track-sends";

export const composeDelivery = async (
  saver: Pick<ReturnType<typeof makeComposeSaver>, "flush">,
  fields: ComposeInput,
  sendAt: Date | undefined
) => {
  const id = await saver.flush(fields);
  if (id === null) {
    throw new Error("The draft was not saved");
  }
  /* A send that finishes deletes its draft, so a retry after a lost
     response gets 404: treat that as sent rather than "This draft is
     gone." while the first send goes out. */
  const accepted = await sendComposeDraft(id, {
    ...(sendAt === undefined ? {} : { sendAt }),
  }).catch((error: unknown) => {
    if (!isNotFound(error)) {
      throw error;
    }
    return null;
  });
  if (accepted !== null) {
    sendTracker.track(composeSend(id, fields.to, accepted, new Date()));
  }
};
