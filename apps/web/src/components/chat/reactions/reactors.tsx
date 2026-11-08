import type { ExternalId } from "@avazal/schema/chat/ids";
import type { Reaction } from "@avazal/schema/chat/messages/message";
import { Fragment } from "react";
import { reactorParts } from "@/chat/emoji/who-reacted";
import { MemberLink } from "@/components/chat/members/member-link";
import { MemberName } from "@/components/chat/members/member-name";

export function Reactors({
  me,
  reaction,
}: {
  readonly me: ExternalId | null;
  readonly reaction: Reaction;
}) {
  return reactorParts(reaction, me).map((part, index) =>
    part.kind === "text" ? (
      <Fragment key={`part:${index}`}>{part.text}</Fragment>
    ) : (
      <MemberLink key={`part:${index}`} memberId={part.memberId}>
        <MemberName memberId={part.memberId} />
      </MemberLink>
    )
  );
}
