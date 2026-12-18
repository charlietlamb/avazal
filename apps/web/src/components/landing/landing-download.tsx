import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { AppleIcon } from "@/components/icons/app-icons";

export function LandingDownload() {
  return (
    <Link className={buttonVariants({ size: "toolbar" })} to="/download">
      <AppleIcon data-icon="inline-start" />
      Download
    </Link>
  );
}
