import type { Attachment } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { SlackAttachment } from "../../schemas/messages/attachments";
import type { SlackFile } from "../../schemas/messages/file";
import { toId } from "../ids";
import { mrkdwnToRichText, plainToRichText } from "../mrkdwn/mrkdwn";
import { decodeEntities } from "../mrkdwn/mrkdwn-angle";
import { listRecordTask } from "../tasks/tasks";
import { epochSecondsToDate, optionalTsDate } from "../ts";
import { workObject } from "../work-object";

const NAMED_COLORS: Readonly<Record<string, string>> = {
  good: "#2EB67D",
  warning: "#ECB22E",
  danger: "#E01E5A",
};
const BARE_HEX = /^[0-9a-f]{6}$/i;
// Slack's fallback for attachments with nothing to show; Slack itself hides it.
const NO_PREVIEW = "[no preview available]";

const color = (value: string | undefined): string | null => {
  if (value === undefined || value === "") {
    return null;
  }
  return NAMED_COLORS[value] ?? (BARE_HEX.test(value) ? `#${value}` : value);
};

const plain = (value: string | undefined): string | null =>
  value === undefined ? null : decodeEntities(value);

const formatted = (
  attachment: SlackAttachment,
  field: "pretext" | "text" | "fields",
  value: string | undefined
): RichText | null => {
  if (value === undefined || value === "") {
    return null;
  }
  return attachment.mrkdwn_in?.includes(field) === true
    ? mrkdwnToRichText(value)
    : plainToRichText(value);
};

const stamp = (ts: SlackAttachment["ts"]): Date | null => {
  if (ts === undefined) {
    return null;
  }
  const date =
    typeof ts === "number" ? epochSecondsToDate(ts) : optionalTsDate(ts);
  return date === null || Number.isNaN(date.getTime()) ? null : date;
};

const isBare = (attachment: SlackAttachment) =>
  attachment.title === undefined &&
  attachment.text === undefined &&
  attachment.pretext === undefined &&
  (attachment.fields ?? []).length === 0 &&
  attachment.image_url === undefined;

const card = (attachment: SlackAttachment): Attachment => ({
  _tag: "Card",
  title: plain(attachment.title),
  titleUrl: attachment.title_link ?? null,
  pretext: formatted(attachment, "pretext", attachment.pretext),
  text: formatted(
    attachment,
    "text",
    isBare(attachment) && attachment.fallback !== NO_PREVIEW
      ? attachment.fallback
      : attachment.text
  ),
  authorName: plain(attachment.author_name),
  authorIconUrl: attachment.author_icon ?? null,
  fields: (attachment.fields ?? []).map((field) => ({
    title: decodeEntities(field.title ?? ""),
    value: formatted(attachment, "fields", field.value) ?? { blocks: [] },
    short: field.short ?? false,
  })),
  imageUrl: attachment.image_url ?? null,
  thumbUrl: attachment.thumb_url ?? null,
  footer: plain(attachment.footer),
  footerIconUrl: attachment.footer_icon ?? null,
  at: stamp(attachment.ts),
  color: color(attachment.color),
});

const isVideo = (attachment: SlackAttachment) =>
  attachment.video_html !== undefined || attachment.video_url !== undefined;

const unfurl = (attachment: SlackAttachment, url: string): Attachment => ({
  _tag: "Unfurl",
  url,
  title: plain(attachment.title),
  text: plain(attachment.text),
  imageUrl:
    attachment.image_url ??
    (isVideo(attachment) ? (attachment.thumb_url ?? null) : null),
  thumbUrl:
    attachment.image_url === undefined && !isVideo(attachment)
      ? (attachment.thumb_url ?? null)
      : null,
  video: isVideo(attachment),
  imageSize:
    attachment.image_url !== undefined &&
    attachment.image_width !== undefined &&
    attachment.image_height !== undefined
      ? { width: attachment.image_width, height: attachment.image_height }
      : null,
  service: plain(attachment.service_name),
  serviceIconUrl: attachment.service_icon ?? null,
});

const share = (attachment: SlackAttachment): Attachment | null => {
  const conversationExternalId = toId(attachment.channel_id);
  const ts = attachment.ts;
  const messageId = typeof ts === "string" ? toId(ts) : null;
  if (conversationExternalId === null || messageId === null) {
    return null;
  }
  const preview = attachment.text ?? attachment.fallback;
  const fileIds = (attachment.files ?? []).flatMap((file) => {
    const fileId = toId(file.id);
    return fileId === null ? [] : [fileId];
  });
  const blocks = (attachment.message_blocks ?? []).flatMap(
    (block) => block.message?.blocks ?? []
  );
  return {
    _tag: "MessageShare",
    conversationExternalId,
    messageId,
    ...(fileIds.length === 0 ? {} : { fileIds }),
    preview:
      preview === undefined
        ? null
        : {
            authorName: plain(attachment.author_name),
            authorIconUrl: attachment.author_icon ?? null,
            text: decodeEntities(preview),
            ...(blocks.length === 0 ? {} : { blocks }),
            ...(attachment.is_reply_unfurl === true ? { inThread: true } : {}),
          },
  };
};

const taskPreview = (attachment: SlackAttachment): Attachment | null => {
  const url = attachment.original_url ?? attachment.from_url;
  const sourceId = toId(attachment.file_id);
  const record = listRecordTask(attachment.list_record);
  return url === undefined || sourceId === null || record === null
    ? null
    : {
        _tag: "TaskPreview",
        url,
        sourceId,
        sourceTitle: plain(attachment.author_name),
        ...record,
      };
};

const isShare = (attachment: SlackAttachment) =>
  attachment.is_msg_unfurl === true || attachment.is_share === true;

const isSharedMessage = (attachment: SlackAttachment) =>
  isShare(attachment) &&
  taskPreview(attachment) === null &&
  share(attachment) !== null;

export const sharedFiles = (
  attachments: readonly SlackAttachment[]
): readonly SlackFile[] =>
  attachments.flatMap((attachment) =>
    isSharedMessage(attachment) ? (attachment.files ?? []) : []
  );

const fromAttachment = (attachment: SlackAttachment): Attachment => {
  const entity = workObject(
    attachment.work_object_entity,
    attachment.original_url ?? attachment.from_url
  );
  if (entity !== null) {
    return entity;
  }
  const preview = taskPreview(attachment);
  if (preview !== null) {
    return preview;
  }
  const shared = isShare(attachment) ? share(attachment) : null;
  if (shared !== null) {
    return shared;
  }
  if (attachment.blocks !== undefined && attachment.blocks.length > 0) {
    return {
      _tag: "ProviderBlocks",
      provider: "slack",
      payload: attachment.blocks,
      frame: {
        source: plain(attachment.service_name ?? attachment.author_name),
        iconUrl: attachment.service_icon ?? attachment.author_icon ?? null,
        color: color(attachment.color),
      },
    };
  }
  const url = attachment.original_url ?? attachment.from_url;
  return url === undefined ? card(attachment) : unfurl(attachment, url);
};

const isEmptyCard = (attachment: Attachment) =>
  attachment._tag === "Card" &&
  attachment.title === null &&
  attachment.pretext === null &&
  attachment.text === null &&
  attachment.fields.length === 0 &&
  attachment.imageUrl === null &&
  attachment.thumbUrl === null &&
  attachment.authorName === null &&
  attachment.footer === null;

export const legacyAttachments = (
  attachments: readonly SlackAttachment[]
): readonly Attachment[] =>
  attachments.map(fromAttachment).filter((item) => !isEmptyCard(item));
