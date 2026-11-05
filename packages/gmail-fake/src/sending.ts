import { bounceReport, recipientsOf } from "./bounces";
import type { FakeState } from "./fake-state";
import type { StoredMessage } from "./mailbox";
import { parseOutgoing } from "./outgoing";
import { messageRef } from "./resources";
import { type RouteContext, readJson } from "./route-context";

const ANGLE_ADDRESS = /<([^>]+)>\s*$/;

const addressOf = (header: string) =>
  (header.match(ANGLE_ADDRESS)?.[1] ?? header).trim().toLowerCase();

const senderOf = (state: FakeState, from: string | undefined) => {
  const verified = [
    state.mailbox.emailAddress,
    ...state.aliases
      .filter((alias) => alias.verificationStatus === "accepted")
      .map((alias) => alias.sendAsEmail),
  ].map(addressOf);
  return from !== undefined && verified.includes(addressOf(from))
    ? from
    : state.mailbox.emailAddress;
};

export const storeOutgoing = (
  state: FakeState,
  now: number,
  raw: string,
  threadId: unknown
) => {
  const outgoing = parseOutgoing(raw);
  const message = state.mailbox.deliver(
    {
      from: senderOf(state, outgoing.from),
      to: outgoing.to,
      ...(outgoing.cc === undefined ? {} : { cc: outgoing.cc }),
      ...(outgoing.bcc === undefined ? {} : { bcc: outgoing.bcc }),
      headers: outgoing.headers,
      ...(outgoing.messageId === undefined
        ? {}
        : { messageId: outgoing.messageId }),
      ...(outgoing.html === undefined ? {} : { html: outgoing.html }),
      subject: outgoing.subject,
      text: outgoing.text,
      files: outgoing.files,
      raw,
      threadId: typeof threadId === "string" ? threadId : undefined,
      labelIds: ["SENT"],
    },
    now
  );
  state.sent.push({ ...message, raw });
  return message;
};

const createOutgoing = async (context: RouteContext) => {
  const body = await readJson(context.request);
  const draft = (body.message ?? body) as Record<string, unknown>;
  return storeOutgoing(
    context.state,
    context.now,
    Buffer.from(String(draft.raw ?? ""), "base64url").toString(),
    draft.threadId
  );
};

const deliverBounces = (context: RouteContext, sent: StoredMessage) => {
  for (const recipient of recipientsOf(sent)) {
    const bounce = context.state.bounces.get(recipient);
    if (bounce !== undefined) {
      context.state.mailbox.deliver(
        bounceReport(
          sent,
          recipient,
          bounce,
          context.state.mailbox.emailAddress
        ),
        context.now
      );
    }
  }
};

export const send = async (context: RouteContext) => {
  const message = await createOutgoing(context);
  deliverBounces(context, message);
  return Response.json({ ...messageRef(message), labelIds: message.labelIds });
};
