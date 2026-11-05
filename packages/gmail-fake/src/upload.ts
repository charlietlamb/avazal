import { apiError } from "./api-error";
import type { FakeState } from "./fake-state";
import { messageRef } from "./resources";
import { storeOutgoing } from "./sending";

const RELATED_BOUNDARY = /boundary="?([^";]+)"?/i;
const PART_HEAD = /\r?\n\r?\n/;
const PART_EDGE = /^\r?\n|\r?\n$/g;

const relatedParts = (contentType: string, body: string) => {
  const boundary = contentType.match(RELATED_BOUNDARY)?.[1] ?? "";
  return body
    .split(`--${boundary}`)
    .slice(1, -1)
    .map((part) => {
      const trimmed = part.replace(PART_EDGE, "");
      const split = trimmed.search(PART_HEAD);
      const head = trimmed.slice(0, split).toLowerCase();
      const content = trimmed.slice(split).replace(PART_HEAD, "");
      return { head, content };
    });
};

export const uploadSend = async (
  state: FakeState,
  request: Request,
  now: number
) => {
  const parts = relatedParts(
    request.headers.get("content-type") ?? "",
    await request.text()
  );
  const metadata = parts.find(({ head }) => head.includes("application/json"));
  const raw = parts.find(({ head }) => head.includes("message/rfc822"));
  if (metadata === undefined || raw === undefined) {
    return apiError(400, "INVALID_ARGUMENT", "Expected metadata and a message");
  }
  const { threadId } = JSON.parse(metadata.content) as Record<string, unknown>;
  const message = storeOutgoing(state, now, raw.content, threadId);
  return Response.json({ ...messageRef(message), labelIds: message.labelIds });
};
