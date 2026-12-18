import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { LandingFooter } from "@/components/landing/landing-footer";
import { PublicSiteFrame } from "@/components/landing/public-site-frame";
import { NewTabBackdrop } from "@/components/new-tab/background/new-tab-backdrop";

const DEFAULT_BACKDROP = <NewTabBackdrop background={null} />;

export function LandingShell({
  backdrop = DEFAULT_BACKDROP,
  backdropClassName = "h-svh",
  headerActions,
  children,
}: {
  readonly backdrop?: ReactNode;
  readonly backdropClassName?: string;
  readonly headerActions?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <PublicSiteFrame
      as="main"
      backdrop={
        backdrop === null ? null : (
          <div className={cn("absolute inset-x-0 top-0", backdropClassName)}>
            {backdrop}
          </div>
        )
      }
      headerActions={headerActions}
    >
      <div className="relative mx-auto flex w-full max-w-360 flex-1 flex-col px-6 sm:px-10">
        {children}
        <LandingFooter />
      </div>
    </PublicSiteFrame>
  );
}
