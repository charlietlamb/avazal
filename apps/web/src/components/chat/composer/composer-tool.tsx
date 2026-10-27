import type { ComponentProps } from "react";
import { COMPOSER_TOOL } from "@/components/chat/composer/composer-styles";

export function ComposerTool(props: ComponentProps<"button">) {
  return (
    <button
      className={COMPOSER_TOOL}
      onMouseDown={(event) => event.preventDefault()}
      type="button"
      {...props}
    />
  );
}
