import { ENTER_MOTION } from "@avazal/ui/lib/motion";
import { cn } from "@avazal/ui/lib/utils";
import {
  fillGreeting,
  greetingFor,
} from "@/components/new-tab/greeting/greetings";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { firstName } from "@/mail/compose/recipients/addresses";

export function NewTabGreeting({ tab }: { readonly tab: string }) {
  const fullName = useSessionUser()?.name;
  return (
    <h1
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-full mb-7 select-none text-balance text-center font-strong in-data-photo:text-media-ink in-data-photo:text-shadow-lg text-ink text-jumbo tracking-heading",
        ENTER_MOTION,
        "starting:translate-y-1.5 duration-reveal group-data-open/new-tab-search:opacity-0 group-data-open/new-tab-search:duration-exit"
      )}
      data-design="new-tab-greeting"
    >
      {fillGreeting(greetingFor(tab), fullName ? firstName(fullName) : null)}
    </h1>
  );
}
