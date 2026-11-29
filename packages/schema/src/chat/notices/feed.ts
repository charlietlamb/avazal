import type { Stream } from "effect";
import { type FeedOptions, sseFeed } from "../../http/sse-feed";
import { decodeNoticeFrame, NOTICE_EVENT, type Notice } from "./notice";

export const noticeFeed = (options: FeedOptions): Stream.Stream<Notice> =>
  sseFeed(options, { event: NOTICE_EVENT, decode: decodeNoticeFrame });
