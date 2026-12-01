import {
  isNoticeFor,
  isRetraction,
  type Notice,
  type NoticeFrame,
  noticeAction,
  noticePlaceIn,
  rememberShown,
} from "@avazal/schema/chat/notices/notice";
import { panelToasts } from "@avazal/ui/lib/notifications/panel-toasts";
import { Schema } from "effect";
import {
  chatNotifier,
  closeBrowserNotice,
  showBrowserNotice,
} from "@/chat/notify";
import { showChatReminder } from "@/components/chat/feedback/chat-toasts";
import { desktop } from "@/lib/desktop/desktop";
import { windowAttended } from "@/lib/desktop/window-attention";
import { storedSchema } from "@/lib/storage/stored-schema";

export type NoticeOpener = (notice: Notice) => () => void;
export type ShareFrame = (frame: NoticeFrame) => void;

const shownStore = storedSchema(
  "avazal:chat-reminders-fired",
  Schema.Array(Schema.String),
  []
);

export const showInApp = (notice: Notice, open: () => void) =>
  showChatReminder(notice.id, notice.title, notice.body, open);

const retract = (id: string) => {
  closeBrowserNotice(id);
  panelToasts.dismiss(id);
};

export const receiveFrame = (frame: NoticeFrame, open: NoticeOpener) => {
  if (isRetraction(frame)) {
    retract(frame.id);
  } else if (
    !(windowAttended() && isNoticeFor(frame, noticePlaceIn(location.href)))
  ) {
    showInApp(frame, open(frame));
  }
};

export const deliverNotice = (
  notice: Notice,
  open: () => void,
  share: ShareFrame = () => undefined
) => {
  if (desktop !== null) {
    desktop.invoke("notify", notice).catch(() => undefined);
    return;
  }
  const shown = shownStore.read();
  const action = noticeAction(notice, {
    attended: windowAttended(),
    href: window.location.href,
    nativeAllowed: chatNotifier().permission() === "granted",
    shown: (id) => shown.includes(id),
  });
  if (action === "skip") {
    return;
  }
  shownStore.write(rememberShown(shown, notice.id));
  if (action === "native") {
    showBrowserNotice(notice, open);
  } else {
    showInApp(notice, open);
    share(notice);
  }
};

export const deliverFrame = (
  frame: NoticeFrame,
  open: NoticeOpener,
  share: ShareFrame
) => {
  if (isRetraction(frame)) {
    retract(frame.id);
    share(frame);
  } else {
    deliverNotice(frame, open(frame), share);
  }
};
