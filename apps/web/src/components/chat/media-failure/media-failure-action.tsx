import { Button } from "@avazal/ui/components/buttons/button";
import type { ComponentProps } from "react";

export function MediaFailureAction(
  props: Omit<ComponentProps<typeof Button>, "size" | "variant">
) {
  return <Button size="mail-sm" type="button" variant="line" {...props} />;
}
