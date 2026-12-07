import { at } from "@/ledger/api/mock/clock";
import {
  type EventSpec,
  ticketRef,
} from "@/ledger/api/mock/seed/event-builder";

const MAILBOX = "charlie@autumn.dev";
const THREAD = "18c2f0a9d4e7b351";

export const CHECKOUT_EMAIL: EventSpec = {
  id: "evt_01mail0958globexcheckout",
  at: at(0, "09:58"),
  sourceId: "src_gmail",
  type: "gmail.message.received",
  actor: "email:user:dana@globex.example",
  subject: "gmail:18c2f0a9d4e7b351",
  title: "Checkout is broken since yesterday",
  text: "Hi Charlie, checkout hangs on the spinner since yesterday's release and our refunds fire twice. Can you take a look today?",
  url: `https://mail.google.com/mail/u/${MAILBOX}/#all/${THREAD}`,
  refs: [ticketRef("ENG-409", "follow_up_of")],
  data: {
    threadId: THREAD,
    mailbox: MAILBOX,
    from: "dana@globex.example",
    important: true,
    actorName: "Dana Ruiz",
  },
};
