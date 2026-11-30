import type { Notice } from "@avazal/schema/chat/notices/notice";
import type { Session } from "@avazal/schema/principal";
import { Context, type Effect } from "effect";

export type SentNoticeKind = Extract<Notice["reason"], "agent" | "urgent">;

export type SentNotice = Omit<Notice, "delivery" | "inApp" | "reason"> & {
  readonly reason: SentNoticeKind;
};

export class SentNotices extends Context.Tag("@avazal/chat/SentNotices")<
  SentNotices,
  {
    readonly between: (
      session: Session,
      from: Date,
      to: Date
    ) => Effect.Effect<readonly SentNotice[]>;
  }
>() {}
