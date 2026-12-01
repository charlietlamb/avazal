import type { Stream } from "effect";
import { type FeedOptions, sseFeed } from "../../http/sse-feed";
import { decodeNoticeFrame, NOTICE_EVENT, type NoticeFrame } from "./notice";

export const noticeFeed = (options: FeedOptions): Stream.Stream<NoticeFrame> =>
  sseFeed(options, { event: NOTICE_EVENT, decode: decodeNoticeFrame });
