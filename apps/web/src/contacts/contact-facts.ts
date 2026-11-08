import type { ContactDetail } from "@avazal/schema/contacts/contacts";
import { messageTime, typicalReply } from "@/mail/mail-time";

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

export const contactRole = ({
  title,
  company,
}: Pick<ContactDetail, "company" | "title">) =>
  [title, company].filter(Boolean).join(" · ") || null;

export const contactFacts = (
  {
    typicalReplyHours,
    lastMetAt,
    nextMeetingAt,
  }: Pick<ContactDetail, "lastMetAt" | "nextMeetingAt" | "typicalReplyHours">,
  now: Date,
  timeZone?: string
): readonly string[] => {
  const reply = typicalReply(typicalReplyHours);
  return [
    reply ? capitalize(reply) : null,
    lastMetAt ? `Last met ${messageTime(lastMetAt, now, timeZone)}` : null,
    nextMeetingAt
      ? `Next meeting ${messageTime(nextMeetingAt, now, timeZone)}`
      : null,
  ].filter((fact) => fact !== null);
};
