import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { GithubLogoIcon } from "@phosphor-icons/react";
import { LandingDownload } from "@/components/landing/landing-download";

export function LandingActions() {
  return (
    <div className="flex items-center gap-2">
      <LandingDownload />
      <a
        className={buttonVariants({ size: "toolbar", variant: "ghost" })}
        href="https://github.com/charlietlamb/avazal"
      >
        <GithubLogoIcon
          aria-hidden="true"
          data-icon="inline-start"
          weight="fill"
        />
        View source
      </a>
    </div>
  );
}
