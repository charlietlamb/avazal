import { Option, Schema } from "effect";
import type { FakeState } from "../fake-state";
import { optional, readBody } from "../http/json-body";
import { messageRef } from "../http/resources";
import { invalidJson, type RouteContext } from "../http/route-context";
import { addressOf } from "./addresses";
import { bounceReport, recipientsOf } from "./bounces";
import type { StoredMessage } from "./mailbox";
import { parseOutgoing } from "./outgoing";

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
  threadId: string | undefined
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
      threadId,
      labelIds: ["SENT"],
    },
    now
  );
  state.sent.push({ ...message, raw });
  return message;
};

const SendBody = Schema.Struct({
  raw: optional(Schema.String),
  threadId: optional(Schema.String),
});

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
  const body = await readBody(SendBody, context.request);
  if (Option.isNone(body)) {
    return invalidJson();
  }
  const message = storeOutgoing(
    context.state,
    context.now,
    Buffer.from(body.value.raw ?? "", "base64url").toString(),
    body.value.threadId
  );
  deliverBounces(context, message);
  return Response.json({ ...messageRef(message), labelIds: message.labelIds });
};
