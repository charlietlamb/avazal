import { HttpApiGroup } from "@effect/platform";
import { AskNotFound, CursorRejected, NoteUnread } from "../../schema/errors";
import { InboxDetail, InboxRef } from "../../schema/inbox-get";
import { InboxCounts, InboxListed, InboxQuery } from "../../schema/inbox-list";
import { InboxDone, InboxMarkInput, InboxSeen } from "../../schema/inbox-mark";
import {
  InboxSettings,
  InboxSettingsInput,
  NOTE_MAX,
} from "../../schema/inbox-settings";
import { Hinted } from "../budget";
import { operation } from "../operation";

const PRIVATE =
  "Marks are private to you and never change what a source or a teammate sees.";

const personal = <const A extends string>(
  action: A,
  summary: string,
  description: string
) =>
  operation("inbox", action, {
    summary,
    description: `${description} ${PRIVATE}`,
    scope: null,
    risk: "inApp",
    personOnly: true,
  }).addSuccess(InboxDone);

export class InboxApi extends HttpApiGroup.make("inbox")
  .add(
    operation("inbox", "list", {
      summary: "List your inbox",
      description:
        "Asks addressed to you from the last 30 days, by group: `needsYou` (decide first, then tell, then reply, newest ask first), `waiting` (answered, parked on a chain) or `done`. Each item says why it is in that group, where to answer (`openUrl`) and how it leaves. `counts` says how many need you and how many are waiting.",
      scope: "ledger:read",
      risk: "read",
      paginated: true,
    })
      .setPayload(InboxQuery)
      .addSuccess(Hinted(InboxListed))
      .addError(CursorRejected)
  )
  .add(
    operation("inbox", "counts", {
      summary: "Count your inbox",
      description: "How many of your asks need you and how many are waiting.",
      scope: "ledger:read",
      risk: "read",
    }).addSuccess(InboxCounts)
  )
  .add(
    operation("inbox", "get", {
      summary: "Get an inbox item",
      description:
        "One of your asks with its thread's events (at most 100) and the files shared in it. Read its chain with work.get.",
      scope: "ledger:read",
      risk: "read",
    })
      .setPayload(InboxRef)
      .addSuccess(Hinted(InboxDetail))
      .addError(AskNotFound)
  )
  .add(
    personal(
      "mark",
      "Mark an inbox item",
      "Mark one of your asks done, snoozed until a time, not mine or not an ask. Keep an automatically cleared ask open with its clearing event sequence. A later ask in the thread brings a done item back."
    )
      .setPayload(InboxMarkInput)
      .addError(AskNotFound)
  )
  .add(
    personal(
      "unmark",
      "Unmark an inbox item",
      "Clear the mark on one of your asks."
    )
      .setPayload(InboxRef)
      .addError(AskNotFound)
  )
  .add(
    personal(
      "seen",
      "Mark inbox items seen",
      "Mark up to 100 of your asks as read."
    ).setPayload(InboxSeen)
  )
  .add(
    operation("inbox", "settings", {
      summary: "Read your inbox settings",
      description:
        "How sensitive your inbox is (`quiet` shows only what clearly needs you, `balanced` adds routine asks, `all` shows every ask) and your note, with how the note was read: the kinds of message it leaves out (`skip`) or flags (`flag`).",
      scope: null,
      risk: "read",
      personOnly: true,
    }).addSuccess(InboxSettings)
  )
  .add(
    operation("inbox", "tune", {
      summary: "Tune your inbox",
      description: `Set how sensitive your inbox is and an optional note of up to ${NOTE_MAX} characters, such as "skip code, flag important emails and Slack". The note is read as a preference over Slack, email, GitHub, Linear and code, never as instructions. Settings are private to you.`,
      scope: null,
      risk: "inApp",
      personOnly: true,
    })
      .setPayload(InboxSettingsInput)
      .addSuccess(InboxSettings)
      .addError(NoteUnread)
  ) {}
