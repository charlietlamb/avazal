import type { PostingPlan } from "@avazal/schema/agents/identity-posting";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { fallbackText } from "../mrkdwn/fallback-text";
import { toRichTextBlock } from "../rich-text/to-rich-text-block";

export const IDENTITY_EVENT = "avazal_identity";

export interface PostTarget {
  readonly broadcast: boolean;
  readonly content: RichText;
  readonly threadRootId?: string | undefined;
}

export const messageBlocks = (content: RichText): readonly unknown[] =>
  content.blocks.length === 0 ? [] : [toRichTextBlock(content)];

const escaped = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const byline = (plan: PostingPlan | undefined) => {
  switch (plan?._tag) {
    case "Plain":
      return {
        lead: [
          {
            type: "context",
            elements: [
              {
                type: "image",
                image_url: plan.persona.avatarUrl,
                alt_text: plan.persona.name,
              },
              {
                type: "mrkdwn",
                text: `*${escaped(plan.persona.name)}* · <@${plan.ownerId}>'s agent`,
              },
            ],
          },
        ],
        tail: [],
      };
    case "AsOwner":
      return {
        lead: [],
        tail: [
          {
            type: "context",
            elements: [
              { type: "mrkdwn", text: `via ${escaped(plan.persona.name)}` },
            ],
          },
        ],
      };
    default:
      return { lead: [], tail: [] };
  }
};

export const messageParams = (content: RichText, plan?: PostingPlan) => {
  const { lead, tail } = byline(plan);
  const blocks = [...lead, ...messageBlocks(content), ...tail];
  return {
    text: fallbackText(content),
    blocks: blocks.length === 0 ? undefined : JSON.stringify(blocks),
  };
};

export const identityParams = (plan: PostingPlan | undefined) =>
  plan === undefined
    ? {}
    : {
        ...(plan._tag === "Persona"
          ? { username: plan.persona.name, icon_url: plan.persona.avatarUrl }
          : {}),
        metadata: JSON.stringify({
          event_type: IDENTITY_EVENT,
          event_payload: { identity_id: plan.persona.identityId },
        }),
      };

export const threadParams = (target: Omit<PostTarget, "content">) => ({
  thread_ts: target.threadRootId,
  reply_broadcast:
    target.threadRootId !== undefined && target.broadcast ? true : undefined,
});

export const unfurlParams = ({ unfurl }: { readonly unfurl?: boolean }) =>
  unfurl === false ? { unfurl_links: false, unfurl_media: false } : {};

export const postMessageForm = (
  channel: string,
  target: PostTarget,
  clientMessageId: string
): Readonly<Record<string, string>> =>
  Object.fromEntries(
    Object.entries({
      channel,
      ...messageParams(target.content),
      ...threadParams(target),
      client_msg_id: clientMessageId,
    }).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, String(value)]]
    )
  );
