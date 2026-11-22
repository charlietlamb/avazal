import { SidebarSectionHeading } from "@avazal/ui/components/sidebar-section/sidebar-section-heading";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SidebarSectionRoot({
  children,
  className,
  count,
  folded = false,
  label,
  onToggle,
  ...props
}: ComponentProps<"section"> & {
  readonly count?: number;
  readonly folded?: boolean;
  readonly label: string;
  readonly onToggle?: () => void;
}) {
  return (
    <section className={cn("flex flex-col pt-3", className)} {...props}>
      <SidebarSectionHeading
        count={count}
        folded={folded}
        label={label}
        onToggle={onToggle}
      />
      {folded ? null : (
        <ul aria-label={label} className="flex flex-col">
          {children}
        </ul>
      )}
    </section>
  );
}
