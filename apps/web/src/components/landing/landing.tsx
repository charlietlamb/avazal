import { createElement } from "react";
import webMcpScript from "@/components/landing/landing-webmcp.js?url&no-inline";
import { webMcpData } from "@/components/landing/landing-webmcp-data";
import { WorkspaceLanding } from "@/components/landing/workspace-landing";
import { useSignInResult } from "@/lib/auth/use-sign-in-result";

export function Landing() {
  useSignInResult();
  return (
    <WorkspaceLanding>
      {createElement("avazal-webmcp", {
        hidden: true,
        "data-tools": webMcpData,
      })}
      <script async src={webMcpScript} type="module" />
    </WorkspaceLanding>
  );
}
