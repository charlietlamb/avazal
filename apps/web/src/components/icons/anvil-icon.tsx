import { MARK_PATH } from "@avazal/ui/lib/theme/brand";
import type { SVGProps } from "react";

const ANVIL_PATH = `${MARK_PATH.split("Z")[0]}Z`;

export function AnvilIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      className="size-4.5"
      fill="currentColor"
      viewBox="7.25 1 9.5 6.5"
      {...props}
    >
      <path d={ANVIL_PATH} />
    </svg>
  );
}
