import {
  type Notice,
  noticeAction,
  rememberShown,
} from "@avazal/schema/chat/notices/notice";
import { Schema } from "effect";
import { chatNotifier, showBrowserNotice } from "@/chat/notify";
import { showChatReminder } from "@/components/chat/feedback/chat-toasts";
import { desktop } from "@/lib/desktop/desktop";
import { windowAttended } from "@/lib/desktop/window-attention";
import { storedSchema } from "@/lib/storage/stored-schema";

const shownStore = storedSchema(
  "avazal:chat-reminders-fired",
  Schema.Array(Schema.String),
  []
);

export const showInApp = (notice: Notice, open: () => void) =>
  showChatReminder(notice.id, notice.title, notice.body, open);

export const deliverNotice = (notice: Notice, open: () => void) => {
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
  }
};
