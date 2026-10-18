import type { Forwarded } from "@avazal/schema/mail";
import { dayRange } from "@/mail/mail-time";

export function ForwardedBlock({
  forwarded,
}: {
  readonly forwarded: Forwarded;
}) {
  return (
    <blockquote className="flex flex-col gap-2 border-ring-line border-l-2 py-0.5 pl-3.5">
      <p className="text-ink-faint text-xs leading-4">
        {`Forwarded · ${forwarded.from.name} · ${dayRange(forwarded.sentAt, forwarded.sentAt)}`}
      </p>
      {forwarded.body.map((paragraph) => (
        <p
          className="text-[14px] text-ink-muted leading-[22px]"
          key={paragraph}
        >
          {paragraph}
        </p>
      ))}
    </blockquote>
  );
}
