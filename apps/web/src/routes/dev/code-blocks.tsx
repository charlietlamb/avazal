import { createFileRoute } from "@tanstack/react-router";
import { CodeBlockVariants } from "@/components/dev/code-blocks/code-block-variants";

export const Route = createFileRoute("/dev/code-blocks")({
  component: CodeBlockVariants,
  ssr: false,
});
