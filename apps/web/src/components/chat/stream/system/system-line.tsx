import type { ExternalId } from "@avazal/schema/chat/ids";
import { Fragment } from "react";
import type { SystemPart } from "@/chat/messages/system-text";
import { MemberLink } from "@/components/chat/members/member-link";
import { MemberName } from "@/components/chat/members/member-name";

const EMPHASIS = "font-medium text-ink-body";

export function SystemLine({
  parts,
  subject,
}: {
  readonly parts: readonly SystemPart[];
  readonly subject: ExternalId | null;
}) {
  return parts.map((part, index) => {
    const key = `${part.kind}:${index}`;
    if (part.kind === "text") {
      return <Fragment key={key}>{part.text}</Fragment>;
    }
    return part.kind === "subject" && subject !== null ? (
      <MemberLink className={EMPHASIS} key={key} memberId={subject}>
        <MemberName memberId={subject} />
      </MemberLink>
    ) : (
      <span className={EMPHASIS} key={key}>
        {part.text}
      </span>
    );
  });
}
