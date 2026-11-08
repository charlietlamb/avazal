import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import type { LinkTarget } from "@/chat/connect/provider-links";
import { LinkOutLabel } from "@/components/chat/link-out-label";

const LINE = buttonVariants({ variant: "line", size: "mail" });

export function SurfaceLinkOut({ to }: { readonly to: LinkTarget }) {
  return <LinkOutLabel className={LINE} to={to} />;
}
