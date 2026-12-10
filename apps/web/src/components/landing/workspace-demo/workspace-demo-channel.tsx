import { HashIcon } from "@phosphor-icons/react";
import { dan, ines } from "@/components/landing/demo/demo-people";
import { DemoSourceIcon } from "@/components/landing/demo/demo-source";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

const MESSAGES = [
  {
    person: ines,
    time: "10:41",
    text: "Custom domains are in production. Waiting on the final smoke test before we post the update.",
  },
  {
    person: dan,
    time: "10:46",
    text: "All green. SSL and redirects both passed.",
  },
] as const;

export function WorkspaceDemoChannel() {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex h-11 shrink-0 items-center gap-2 border-border-subtle border-b px-3 text-ink text-label">
        <HashIcon className="size-4 text-icon" />
        <span className="font-semibold">launch</span>
        <DemoSourceIcon className="ml-auto" kind="slack" size={14} />
      </header>
      <div className="flex flex-col gap-4 px-4 pt-5">
        {MESSAGES.map(({ person, time, text }) => (
          <div className="flex gap-2.5" key={person.id}>
            <PersonAvatar person={person} />
            <div className="min-w-0">
              <div className="mb-0.5 flex items-baseline gap-2">
                <span className="font-semibold text-ink text-label">
                  {person.name}
                </span>
                <span className="text-ink-muted text-xs tabular-nums">
                  {time}
                </span>
              </div>
              <p className="text-ink-body text-message leading-5">{text}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="mx-4 mt-5 rounded-lg border border-border-subtle bg-alpha-2 px-3 py-2.5">
        <div className="font-medium text-ink text-xs">Draft · not sent</div>
        <p className="mt-1 text-ink-body text-message leading-5">
          Custom domains are live, with automatic SSL and redirects.
        </p>
      </div>
    </div>
  );
}
