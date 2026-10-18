import { INBOX, message, type ThreadData } from "@/mail/fixtures/build";
import { charlie, james, tom } from "@/mail/fixtures/contacts";

const pricing: ThreadData = {
  id: "thr_usage_pricing",
  subject: "Re: Usage-based pricing questions",
  category: "customers",
  triage: "waiting",
  status: INBOX,
  participants: [tom, charlie],
  messages: [
    message({
      id: "msg_metered",
      threadId: "thr_usage_pricing",
      from: tom,
      to: [charlie],
      sentAt: "2025-10-14T13:10:00Z",
      body: ["Do you support metered tiers, or only seat based?"],
    }),
    message({
      id: "msg_metered_answer",
      threadId: "thr_usage_pricing",
      from: charlie,
      to: [tom],
      sentAt: "2025-10-15T10:00:00Z",
      body: [
        "Yes, metered tiers are supported. I've attached a sample plan for 50k events a month. Could you share your rough volumes so I can price it properly?",
      ],
    }),
  ],
  waiting: {
    since: "2025-10-15T10:00:00Z",
    typicalReply: "he usually replies within a day",
  },
  followUp: {
    sendAt: "2025-10-23T09:00:00Z",
    condition: "if_no_reply",
    body: "Hi Tom, just bumping this. Even a ballpark on monthly events would let me send a proper quote.",
  },
};

const dataRoom: ThreadData = {
  id: "thr_data_room",
  subject: "Data room access",
  category: "investors",
  triage: "waiting",
  status: INBOX,
  participants: [james, charlie],
  messages: [
    message({
      id: "msg_data_room_ask",
      threadId: "thr_data_room",
      from: james,
      to: [charlie],
      sentAt: "2025-10-13T15:30:00Z",
      body: ["Could you share data room access before our IC on the 24th?"],
    }),
    message({
      id: "msg_data_room_shared",
      threadId: "thr_data_room",
      from: charlie,
      to: [james],
      sentAt: "2025-10-14T09:00:00Z",
      body: [
        "Shared with you and the team. Let me know if anything is missing.",
      ],
    }),
  ],
  waiting: {
    since: "2025-10-14T09:00:00Z",
    typicalReply: "he usually replies within two days",
  },
  followUp: {
    sendAt: "2025-10-20T09:00:00Z",
    condition: "if_no_reply",
    body: "Hi James, checking the data room worked for you. Happy to walk the team through it before the IC.",
  },
};

export const WAITING: readonly ThreadData[] = [pricing, dataRoom];
