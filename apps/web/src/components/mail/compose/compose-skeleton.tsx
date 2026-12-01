import { cn } from "@avazal/ui/lib/utils";
import { PencilSimpleIcon } from "@phosphor-icons/react";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";
import { HomeHeader } from "@/components/chat/home/home-header";

export function ComposeSkeleton() {
  return (
    <>
      <HomeHeader icon={PencilSimpleIcon} title="New email" />
      <div className="flex min-h-0 flex-1 flex-col p-4">
        <div aria-hidden className={cn(COMPOSER_CARD, "min-h-0 flex-1")} />
      </div>
    </>
  );
}
