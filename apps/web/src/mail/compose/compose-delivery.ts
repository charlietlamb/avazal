import { browserTimeZone } from "@/lib/browser-time-zone";
import { isNotFound } from "@/lib/network/api";
import { sendComposeDraft } from "@/mail/api/compose-api";
import type {
  ComposeInput,
  makeComposeSaver,
} from "@/mail/compose/compose-saver";
import { sendTracker } from "@/mail/sending/send-tracker";
import { composeSend } from "@/mail/sending/track-sends";
import type { GatedDelivery } from "@/mail/sending/use-gated-send";

export const composeDelivery = async (
  saver: Pick<ReturnType<typeof makeComposeSaver>, "flush">,
  fields: ComposeInput
): Promise<GatedDelivery> => {
  const id = await saver.flush(fields);
  if (id === null) {
    throw new Error("The draft was not saved");
  }
  const timeZone = browserTimeZone();
  return {
    source: {
      key: JSON.stringify(fields),
      request: () =>
        Promise.resolve({ _tag: "compose", composeId: id, timeZone }),
    },
    deliver: async (options) => {
      /* A send that finishes deletes its draft, so a retry after a lost
         response gets 404: treat that as sent rather than "This draft is
         gone." while the first send goes out. */
      const accepted = await sendComposeDraft(id, {
        ...options,
        timeZone,
      }).catch((error: unknown) => {
        if (!isNotFound(error)) {
          throw error;
        }
        return null;
      });
      if (accepted !== null) {
        sendTracker.track(composeSend(id, fields.to, accepted, new Date()));
      }
    },
  };
};
