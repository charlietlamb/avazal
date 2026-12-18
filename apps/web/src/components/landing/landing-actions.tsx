import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";

export function LandingActions({ size }: { readonly size: "sm" | "xl" }) {
  const className = size === "sm" ? "px-3 text-label" : undefined;

  return (
    <div className="flex items-center gap-2">
      <Link className={cn(buttonVariants({ size }), className)} to="/download">
        Download
      </Link>
      <a
        className={cn(buttonVariants({ size, variant: "outline" }), className)}
        href="https://github.com/charlietlamb/avazal"
      >
        View source
      </a>
    </div>
  );
}
