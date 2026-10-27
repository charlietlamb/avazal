import { NoticeAction } from "@avazal/ui/components/notice/notice-action";
import { NoticeDetail } from "@avazal/ui/components/notice/notice-detail";
import { NoticeIcon } from "@avazal/ui/components/notice/notice-icon";
import { NoticeRoot } from "@avazal/ui/components/notice/notice-root";
import { NoticeText } from "@avazal/ui/components/notice/notice-text";
import { NoticeTitle } from "@avazal/ui/components/notice/notice-title";

export const Notice = Object.assign(NoticeRoot, {
  Action: NoticeAction,
  Detail: NoticeDetail,
  Icon: NoticeIcon,
  Text: NoticeText,
  Title: NoticeTitle,
});
