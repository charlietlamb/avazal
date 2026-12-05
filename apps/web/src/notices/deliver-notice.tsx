import {
  isNoticeFor,
  type Notice,
  type NoticeAction,
  noticeAction,
  noticePlaceIn,
  rememberShown,
} from "@avazal/schema/chat/notices/notice";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { ToastBellIcon } from "@avazal/ui/components/toast/toast-icons";
import { STICKY } from "@avazal/ui/lib/notifications/toast-durations";
import { Schema } from "effect";
import {
  chatNotifier,
  closeBrowserNotice,
  showBrowserNotice,
} from "@/chat/notify";
import { desktop } from "@/lib/desktop/desktop";
import { windowAttended } from "@/lib/desktop/window-attention";
import { storedSchema } from "@/lib/storage/stored-schema";

export type NoticeOpener = (notice: Notice) => () => void;

const shownStore = storedSchema(
  "avazal:chat-reminders-fired",
  Schema.Array(Schema.String),
  []
);

export const showInApp = (notice: Notice, open: () => void) =>
  toast.info({
    action: { label: "Open", run: open, shortcut: "enter" },
    detail: notice.body,
    duration: STICKY,
    icon: <ToastBellIcon />,
    id: notice.id,
    title: notice.title,
  });

export const retractNotice = (id: string) => {
  closeBrowserNotice(id);
  toast.dismiss(id);
};

export const receiveInApp = (notice: Notice, open: NoticeOpener) => {
  if (
    !(windowAttended() && isNoticeFor(notice, noticePlaceIn(location.href)))
  ) {
    showInApp(notice, open(notice));
  }
};

export const browserNoticeShown = (id: string) =>
  shownStore.read().includes(id);

export const browserNoticeAction = (
  notice: Notice,
  nativeAllowed = chatNotifier().permission() === "granted"
) =>
  noticeAction(notice, {
    attended: windowAttended(),
    href: window.location.href,
    nativeAllowed,
    shown: browserNoticeShown,
  });

export const showBrowserDelivery = async (
  notice: Notice,
  open: () => void,
  action: Exclude<NoticeAction, "skip">,
  canFallback = () => true
) => {
  if (action === "native") {
    const result = await showBrowserNotice(notice, open);
    if (result === "shown") {
      shownStore.write(rememberShown(shownStore.read(), notice.id));
      return "native";
    }
    if (result === "uncertain") {
      return result;
    }
    if (!canFallback() || browserNoticeAction(notice, false) !== "inApp") {
      return "skip";
    }
  }
  showInApp(notice, open);
  shownStore.write(rememberShown(shownStore.read(), notice.id));
  return "inApp";
};

export const deliverNotice = (notice: Notice, open: () => void) => {
  if (desktop !== null) {
    desktop.invoke("notify", notice).catch(() => undefined);
    return;
  }
  const action = browserNoticeAction(notice);
  if (action !== "skip") {
    showBrowserDelivery(notice, open, action).catch(() => undefined);
  }
};
