import { cn } from "@avazal/ui/lib/utils";
import type { AppSelect } from "@/chat/app-content/app-content";
import { CONTROL_FACE } from "@/components/chat/controls/select-styles";

export const faceClass = (select: AppSelect) =>
  cn(
    CONTROL_FACE,
    "w-50 pr-2",
    select.source === "users" && "pl-1.5",
    select.multi && "h-auto min-h-7 w-105 max-w-full flex-wrap gap-1 py-1 pl-1"
  );
