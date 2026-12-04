import { describe, expect, test } from "bun:test";
import type { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import type { FileRoutesByTo } from "@/routeTree.gen";

type WorkspacePath = (typeof WORKSPACE_PATHS)[keyof typeof WORKSPACE_PATHS];

type Unrouted = Exclude<WorkspacePath, keyof FileRoutesByTo>;

describe("WORKSPACE_PATHS", () => {
  test("every path is a route, except the invite prefix", () => {
    const onlyInvitePrefix: [Unrouted] extends [
      typeof WORKSPACE_PATHS.acceptInvite,
    ]
      ? true
      : false = true;
    expect(onlyInvitePrefix).toBe(true);
  });
});
