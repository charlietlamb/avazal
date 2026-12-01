import {
  DraftId,
  type ReplyRequest,
  type ThreadDetail,
} from "@avazal/schema/mail/ai";
import { Attachment } from "@avazal/schema/mail/content/attachment";
import {
  OutboxId,
  type SendAccepted,
} from "@avazal/schema/mail/sending/outbox";
import { Schema } from "effect";
import { useEffect } from "react";
import type { FixtureState } from "@/components/dev/dev-states";
import {
  at,
  FIXTURE_NOW,
  message,
  OWNER,
  thread,
} from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { readyDraft } from "@/components/dev/mail/fixtures/mail-fixture-drafts";
import { sendTracker } from "@/mail/sending/send-tracker";
import { replySend } from "@/mail/sending/track-sends";

const LENA = "Lena Ortiz <lena@harborpm.com>";
const OUTBOX = OutboxId.make("mout_fixture");
const HOUR_MS = 3_600_000;
const SEND_WINDOW_MS = 10_000;

const attachments = Schema.decodeSync(Schema.Array(Attachment))([
  {
    key: "org/org_fixture/att_boarddeck",
    filename: "Board-deck.pdf",
    contentType: "application/pdf",
    size: 31_457_280,
  },
]);

const REPLY: ReplyRequest = {
  draftId: DraftId.make("mdrf_lena"),
  body: "Thursday works. I'll send the revised deck tonight and walk you through the changes on the call.",
  gapValues: {},
  recipients: { to: [LENA], cc: [] },
};

const lenaThread = (sending: boolean): ThreadDetail => {
  const draft = readyDraft("lena", { body: REPLY.body, to: [LENA] });
  return thread("mthr_lena", {
    from: LENA,
    subject: "Board deck for Thursday",
    tab: "needs_reply",
    draft: sending
      ? {
          ...draft,
          sending: {
            outboxId: OUTBOX,
            status: "scheduled",
            sendAt: FIXTURE_NOW,
          },
        }
      : draft,
    messages: [
      message("mmsg_lena_1", {
        from: LENA,
        to: OWNER,
        sentAt: at(19, 9, 12),
        text: "Can you send the board deck before Thursday's call? I'd like to read it beforehand.\n\nLena",
      }),
    ],
  });
};

export const REPLY_STATE_SETS: Partial<
  Record<FixtureState, readonly ThreadDetail[]>
> = {
  "send-pending": [lenaThread(true)],
  "send-scheduled": [lenaThread(true)],
  "send-failed": [lenaThread(false)],
};

const THURSDAY_MORNING = new Date(2026, 9, 22, 9);

const receipt = (state: FixtureState): SendAccepted =>
  state === "send-scheduled"
    ? {
        outboxId: OUTBOX,
        sendAt: THURSDAY_MORNING,
        undoUntil: new Date(FIXTURE_NOW.getTime() + SEND_WINDOW_MS),
      }
    : {
        outboxId: OUTBOX,
        sendAt: FIXTURE_NOW,
        undoUntil: new Date(Date.now() + HOUR_MS),
      };

const seed = (state: FixtureState) => {
  const reply = state === "send-failed" ? { ...REPLY, attachments } : REPLY;
  sendTracker.track(
    replySend(lenaThread(false), reply, receipt(state), FIXTURE_NOW)
  );
  if (state === "send-failed") {
    sendTracker.updated({
      outboxId: OUTBOX,
      status: "failed",
      sendAt: FIXTURE_NOW,
      attempts: 1,
      error: { _tag: "Rejected", reason: "Gmail caps attachments at 25 MB." },
    });
  }
};

export function useFixtureSends(state: FixtureState) {
  useEffect(() => {
    if (REPLY_STATE_SETS[state] === undefined) {
      return;
    }
    seed(state);
    return () => sendTracker.forget(OUTBOX);
  }, [state]);
}
