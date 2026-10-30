import type { ReactNode } from "react";

export function TabMarkIcon({ mark }: { readonly mark: ReactNode }) {
  return (
    <span className="flex size-4 items-center justify-center text-icon [&_svg]:size-3.5">
      {mark}
    </span>
  );
}
