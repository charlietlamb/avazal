import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon, HashIcon, HouseIcon } from "@phosphor-icons/react";
import { dan, ines, sarah } from "@/components/landing/demo/demo-people";
import { DemoWorkspaceMark } from "@/components/landing/demo/demo-workspace-mark";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

const CHANNELS = ["general", "engineering", "launch", "customer-feedback"];

export function SlackDemoSidebar() {
  return (
    <div className="hidden w-45 shrink-0 border-border border-r bg-alpha-2 lg:block xl:w-50">
      <div className="flex h-11 items-center gap-2 border-border border-b px-3 text-ink text-label">
        <DemoWorkspaceMark />
        <span className="font-semibold">Fernhouse</span>
        <CaretDownIcon className="size-3 text-icon" />
      </div>
      <div className="space-y-5 px-2 pt-3 text-ink-muted text-label">
        <div className="flex items-center gap-2 px-2">
          <HouseIcon className="size-4" /> Home
        </div>
        <div>
          <div className="mb-1.5 px-2 font-medium text-xs">Channels</div>
          {CHANNELS.map((channel) => (
            <div
              className={cn(
                "flex h-7 items-center gap-2 rounded-control px-2",
                channel === "launch" && "bg-alpha-8 font-semibold text-ink"
              )}
              key={channel}
            >
              <HashIcon className="size-4 shrink-0" />
              <span className="truncate">{channel}</span>
            </div>
          ))}
        </div>
        <div>
          <div className="mb-1.5 px-2 font-medium text-xs">Direct messages</div>
          {[ines, dan, sarah].map((person) => (
            <div className="flex h-7 items-center gap-2 px-2" key={person.id}>
              <PersonAvatar person={person} size={16} />
              {person.name}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
