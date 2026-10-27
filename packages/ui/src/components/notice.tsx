import { NoticeAction } from "@avazal/ui/components/notice/notice-action";
import { NoticeIcon } from "@avazal/ui/components/notice/notice-icon";
import { NoticeRoot } from "@avazal/ui/components/notice/notice-root";
import { NoticeText } from "@avazal/ui/components/notice/notice-text";

export const Notice = Object.assign(NoticeRoot, {
  Action: NoticeAction,
  Icon: NoticeIcon,
  Text: NoticeText,
});
