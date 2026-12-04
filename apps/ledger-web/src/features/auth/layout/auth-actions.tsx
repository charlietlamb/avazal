import type { ReactNode } from "react";

export function AuthActions({ children }: { readonly children: ReactNode }) {
  return <div className="flex w-full flex-col gap-3">{children}</div>;
}
