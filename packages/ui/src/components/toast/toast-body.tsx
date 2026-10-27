import type { ComponentProps } from "react";

export function ToastBody({
  variant = "status",
  ...props
}: ComponentProps<"div"> & { readonly variant?: "alert" | "status" }) {
  return (
    <div
      aria-live={variant === "alert" ? "assertive" : "polite"}
      className="contents"
      role={variant}
      {...props}
    />
  );
}
