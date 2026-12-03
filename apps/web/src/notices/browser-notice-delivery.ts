import { makeNoticeClaim } from "@avazal/schema/chat/notices/feed";
import {
  isRetraction,
  Notice,
  type NoticeAction,
  NoticeFrame,
  rememberShown,
} from "@avazal/schema/chat/notices/notice";
import { Effect, Option, Schema } from "effect";
import {
  browserNoticeAction,
  browserNoticeShown,
  type NoticeOpener,
  receiveInApp,
  retractNotice,
  showBrowserDelivery,
} from "@/notices/deliver-notice";

const BroadcastFrame = Schema.Union(
  NoticeFrame,
  Schema.TaggedStruct("NoticeOffered", { notice: Notice })
);
const wire = Schema.parseJson(BroadcastFrame);
const encode = Schema.encodeSync(wire);
const decode = Schema.decodeUnknownOption(wire);

export const browserNoticeDelivery = (
  tabs: BroadcastChannel,
  open: NoticeOpener
) => {
  let closed = false;
  const { acknowledge, claim, release } = makeNoticeClaim((path, init) =>
    fetch(path, { ...init, credentials: "include" })
  );
  let settledOffers: readonly string[] = [];
  let abandoned: readonly string[] = [];
  let retracted: readonly string[] = [];
  const pending = new Map<string, boolean>();
  const share = (frame: typeof BroadcastFrame.Type) => {
    if (!closed) {
      tabs.postMessage(encode(frame));
    }
  };
  const retract = (id: string) => {
    retracted = rememberShown(retracted, id);
    retractNotice(id);
  };
  const opener: NoticeOpener = (notice) => () => {
    retract(notice.id);
    share({ _tag: "NoticeRetracted", id: notice.id });
    open(notice)();
  };

  const settle = async (
    notice: Notice,
    delivered: NoticeAction | "uncertain",
    attempted: boolean
  ) => {
    if (retracted.includes(notice.id)) {
      return false;
    }
    if (delivered === "uncertain") {
      abandoned = rememberShown(abandoned, notice.id);
      return false;
    }
    if (delivered === "inApp") {
      share(notice);
    }
    if (!notice.offered) {
      return true;
    }
    if (delivered !== "skip" || browserNoticeShown(notice.id)) {
      return Effect.runPromise(acknowledge(notice.id));
    }
    if (attempted) {
      abandoned = rememberShown(abandoned, notice.id);
    }
    await Effect.runPromise(release(notice.id));
    return false;
  };

  const dispatch = async (notice: Notice) => {
    const won =
      notice.offered !== true || (await Effect.runPromise(claim(notice.id)));
    if (!won || retracted.includes(notice.id)) {
      return false;
    }
    const action = closed ? "skip" : browserNoticeAction(notice);
    const delivered =
      action === "skip"
        ? action
        : await showBrowserDelivery(
            notice,
            opener(notice),
            action,
            () => !(closed || retracted.includes(notice.id))
          );
    return settle(notice, delivered, action !== "skip");
  };

  const offer = async (notice: Notice) => {
    if (
      closed ||
      settledOffers.includes(notice.id) ||
      retracted.includes(notice.id) ||
      abandoned.includes(notice.id)
    ) {
      return;
    }
    if (pending.has(notice.id)) {
      pending.set(notice.id, true);
      return;
    }
    if (
      browserNoticeAction(notice) === "skip" &&
      !(notice.offered && browserNoticeShown(notice.id))
    ) {
      return;
    }
    pending.set(notice.id, false);
    let settled = false;
    try {
      settled = await dispatch(notice);
      if (settled && notice.offered) {
        settledOffers = rememberShown(settledOffers, notice.id);
      }
    } finally {
      const retry = !settled && pending.get(notice.id);
      pending.delete(notice.id);
      if (retry) {
        offer(notice).catch(() => undefined);
      }
    }
  };

  tabs.onmessage = (event: MessageEvent<unknown>) => {
    const frame = decode(event.data);
    if (Option.isNone(frame)) {
      return;
    }
    const value = frame.value;
    if ("_tag" in value && value._tag === "NoticeOffered") {
      offer(value.notice).catch(() => undefined);
    } else if (isRetraction(value)) {
      retract(value.id);
    } else if (!retracted.includes(value.id)) {
      receiveInApp(value, opener);
    }
  };

  return {
    deliver: (frame: NoticeFrame) => {
      if (isRetraction(frame)) {
        retract(frame.id);
        share(frame);
      } else {
        if (frame.offered) {
          share({ _tag: "NoticeOffered", notice: frame });
        }
        offer(frame).catch(() => undefined);
      }
    },
    close: () => {
      closed = true;
      tabs.close();
    },
  };
};
