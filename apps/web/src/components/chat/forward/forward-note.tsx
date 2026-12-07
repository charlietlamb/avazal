import { FIELD_SURFACE } from "@avazal/ui/lib/field";
import { cn } from "@avazal/ui/lib/utils";
import { Composer } from "@/components/chat/composer/frame/composer";

export function ForwardNote() {
  return (
    <Composer.Frame>
      <Composer.Suggestions />
      <div className={cn(FIELD_SURFACE, "min-h-14 px-0.5 py-2")}>
        <Composer.Input />
      </div>
    </Composer.Frame>
  );
}
