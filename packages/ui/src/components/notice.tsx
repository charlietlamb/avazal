import { NoticeAction } from "@avazal/ui/components/notice/notice-action";
import { NoticeBody } from "@avazal/ui/components/notice/notice-body";
import { NoticeIcon } from "@avazal/ui/components/notice/notice-icon";
import { NoticeRoot } from "@avazal/ui/components/notice/notice-root";
import { NoticeText } from "@avazal/ui/components/notice/notice-text";
import { NoticeTitle } from "@avazal/ui/components/notice/notice-title";

export const Notice = Object.assign(NoticeRoot, {
  Action: NoticeAction,
  Body: NoticeBody,
  Icon: NoticeIcon,
  Text: NoticeText,
  Title: NoticeTitle,
});
