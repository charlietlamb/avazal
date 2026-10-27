import { cn } from "@avazal/ui/lib/utils";
import { Composer } from "@/components/chat/composer/composer";
import { FIELD } from "@/components/chat/forward/forward-styles";

export function ForwardNote() {
  return (
    <Composer.Frame>
      <Composer.Suggestions />
      <div className={cn(FIELD, "min-h-14 px-0.5 py-2")}>
        <Composer.Input className="text-label" />
      </div>
    </Composer.Frame>
  );
}
