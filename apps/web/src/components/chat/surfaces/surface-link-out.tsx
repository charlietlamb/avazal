import { buttonVariants } from "@avazal/ui/lib/button-variants";
import type { LinkTarget } from "@/chat/provider-links";
import { LinkOutLabel } from "@/components/chat/link-out-label";

const LINE = buttonVariants({ variant: "line", size: "mail" });

export function SurfaceLinkOut({ to }: { readonly to: LinkTarget }) {
  return <LinkOutLabel className={LINE} to={to} />;
}
