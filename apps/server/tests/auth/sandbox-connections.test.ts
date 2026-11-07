import { describe, expect, test } from "bun:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core/dialect";
import {
  RealConnectionsInTestOrg,
  realChatWorkspaces,
  realMailboxes,
  sandboxChatWorkspaces,
  sandboxMailboxes,
} from "../../src/dev/seed/sandbox-connections";

const dialect = new PgDialect();

const render = (condition: SQL | undefined) => {
  if (condition === undefined) {
    throw new Error("expected a filter");
  }
  return dialect.sqlToQuery(condition);
};

describe("sandbox seed filters", () => {
  test("the mailbox reset only matches sandbox mailboxes in the test org", () => {
    const query = render(sandboxMailboxes("org_test"));
    expect(query.sql).toBe(
      '("mail_accounts"."organization_id" = $1 and "mail_accounts"."provider" = $2)'
    );
    expect(query.params).toEqual(["org_test", "sandbox"]);
  });

  test("the chat reset only matches sandbox workspaces in the test org", () => {
    const query = render(sandboxChatWorkspaces("org_test"));
    expect(query.sql).toBe(
      '("chat_workspaces"."organization_id" = $1 and "chat_workspaces"."provider" = $2)'
    );
    expect(query.params).toEqual(["org_test", "sandbox"]);
  });

  test("the refusal looks for every non-sandbox mailbox and workspace", () => {
    expect(render(realMailboxes("org_test")).sql).toContain(
      '"mail_accounts"."provider" <> $2'
    );
    expect(render(realChatWorkspaces("org_test")).sql).toContain(
      '"chat_workspaces"."provider" <> $2'
    );
  });

  test("the refusal names the real providers it found", () => {
    const error = new RealConnectionsInTestOrg({
      organizationId: "org_test",
      providers: ["google", "slack"],
    });
    expect(error.message).toContain("google, slack");
    expect(error._tag).toBe("RealConnectionsInTestOrg");
  });
});
