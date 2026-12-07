import { describe, expect, test } from "bun:test";
import { chainDeploy } from "@/ledger/features/chains/chain-deploy";
import {
  autumnChain,
  deploy,
  event,
  REPO,
} from "@/ledger/features/chains/chain-link-fixtures";
import { chainLinks } from "@/ledger/features/chains/chain-links";

describe("chainDeploy", () => {
  test("two preview and two staging apps reach staging, linking the latest", () => {
    expect(chainDeploy(autumnChain)).toEqual({
      tier: "Staging",
      targets: 2,
      url: "https://staging–autumn-vite.example/183c92bee",
    });
  });

  test("production outranks staging and preview", () => {
    expect(
      chainDeploy([
        deploy("preview", "Preview – web", "aaa"),
        deploy("deployment", "Production – web", "bbb"),
        deploy("preview", "staging – web", "ccc"),
      ])
    ).toEqual({
      tier: "Production",
      targets: 1,
      url: "https://Production–web.example/bbb",
    });
  });

  test("a Vercel production target counts as production", () => {
    expect(
      chainDeploy([
        event("vercel.deployment.succeeded", "vercel:dpl_1", {
          project: "api",
          target: "production",
        }),
      ])
    ).toEqual({ tier: "Production", targets: 1 });
  });

  test("apps count per repo or project, and a project name never sets the tier", () => {
    expect(
      chainDeploy([
        event("github.deployment.success", "github:a/web/deployments/1", {
          repo: "a/web",
          environment: "production",
        }),
        event("github.deployment.success", "github:a/api/deployments/2", {
          repo: "a/api",
          environment: "production",
        }),
      ])
    ).toEqual({ tier: "Production", targets: 2 });
    expect(
      chainDeploy([
        event("vercel.deployment.succeeded", "vercel:dpl_2", {
          project: "production-web",
          target: "preview",
        }),
      ])
    ).toEqual({ tier: "Preview", targets: 1 });
  });

  test("a Slack production deploy counts as production and is no link", () => {
    const url = "https://acme.slack.com/archives/C9/p173301";
    const items = [
      deploy("preview", "staging – web", "aaa"),
      event(
        "slack.deployment.succeeded",
        "slack-deploy:C9:1733.01",
        {
          state: "succeeded",
          environment: "production",
          repo: REPO,
          sha: "aaa",
        },
        url
      ),
    ];
    expect(chainDeploy(items)).toEqual({ tier: "Production", targets: 1, url });
    expect(chainLinks(items)).toEqual([]);
  });

  test("failed or pending deploys reach nothing", () => {
    expect(
      chainDeploy([
        event("github.deployment.failure", "github:a/b/deployments/1", {
          environment: "production",
        }),
        event("github.preview.in_progress", "github:a/b/deployments/2", {
          environment: "Preview",
        }),
        event("slack.deployment.failed", "slack-deploy:C9:1", {
          environment: "production",
        }),
      ])
    ).toBeUndefined();
  });
});
