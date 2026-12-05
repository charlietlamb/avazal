import { createFileRoute } from "@tanstack/react-router";
import { GitHubScopePreview } from "@/components/dev/github-scope/github-scope-preview";

export const Route = createFileRoute("/dev/github-scope")({
  component: GitHubScopePreview,
  ssr: false,
});
