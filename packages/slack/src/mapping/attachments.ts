import type { Attachment } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import type { SlackAttachment } from "../schemas/attachments";
import { toId } from "./ids";
import { mrkdwnToRichText, plainToRichText } from "./mrkdwn";
import { decodeEntities } from "./mrkdwn-angle";

const NAMED_COLORS: Readonly<Record<string, string>> = {
  good: "#2EB67D",
  warning: "#ECB22E",
  danger: "#E01E5A",
};
const BARE_HEX = /^[0-9a-f]{6}$/i;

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
  field: "pretext" | "text",
  value: string | undefined
): RichText | null => {
  if (value === undefined || value === "") {
    return null;
  }
  return attachment.mrkdwn_in?.includes(field) === true
    ? mrkdwnToRichText(value)
    : plainToRichText(value);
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
    isBare(attachment) ? attachment.fallback : attachment.text
  ),
  authorName: plain(attachment.author_name),
  authorIconUrl: attachment.author_icon ?? null,
  fields: (attachment.fields ?? []).map((field) => ({
    title: decodeEntities(field.title ?? ""),
    value: decodeEntities(field.value ?? ""),
    short: field.short ?? false,
  })),
  imageUrl: attachment.image_url ?? null,
  footer: plain(attachment.footer),
  color: color(attachment.color),
});

const unfurl = (attachment: SlackAttachment, url: string): Attachment => ({
  _tag: "Unfurl",
  url,
  title: plain(attachment.title),
  text: plain(attachment.text),
  imageUrl: attachment.image_url ?? attachment.thumb_url ?? null,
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
  return {
    _tag: "MessageShare",
    conversationExternalId,
    messageId,
    preview:
      preview === undefined
        ? null
        : {
            authorName: plain(attachment.author_name),
            text: decodeEntities(preview),
          },
  };
};

const fromAttachment = (attachment: SlackAttachment): Attachment => {
  const isShare =
    attachment.is_msg_unfurl === true || attachment.is_share === true;
  const shared = isShare ? share(attachment) : null;
  if (shared !== null) {
    return shared;
  }
  if (attachment.blocks !== undefined && attachment.blocks.length > 0) {
    return {
      _tag: "ProviderBlocks",
      provider: "slack",
      payload: attachment.blocks,
    };
  }
  const url = attachment.original_url ?? attachment.from_url;
  return url === undefined ? card(attachment) : unfurl(attachment, url);
};

export const legacyAttachments = (
  attachments: readonly SlackAttachment[]
): readonly Attachment[] => attachments.map(fromAttachment);
