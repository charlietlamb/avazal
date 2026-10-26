import { expect, test } from "bun:test";
import { Schema } from "effect";
import { OPTIONAL_USER_SCOPES, USER_SCOPES } from "../src/scopes";

const Manifest = Schema.Struct({
  oauth_config: Schema.Struct({
    scopes: Schema.Struct({
      user: Schema.Array(Schema.String),
      user_optional: Schema.Array(Schema.String),
    }),
  }),
});

const UNUSED_SCOPES = [
  "team.billing:read",
  "team.preferences:read",
  "usergroups:write",
] as const;

const manifestOf = async (name: string) =>
  Schema.decodeUnknownSync(Manifest)(
    Bun.YAML.parse(
      await Bun.file(
        new URL(`../../../infra/slack/${name}`, import.meta.url)
      ).text()
    )
  );

const manifests = await Promise.all([
  manifestOf("manifest.dev.yml"),
  manifestOf("manifest.prod.yml"),
]);

test("each manifest grants exactly the scopes we request", () => {
  for (const manifest of manifests) {
    expect(manifest.oauth_config.scopes.user.toSorted()).toEqual(
      USER_SCOPES.toSorted()
    );
    expect(manifest.oauth_config.scopes.user_optional.toSorted()).toEqual(
      [...OPTIONAL_USER_SCOPES].toSorted()
    );
  }
});

test("scopes no method needs are never requested", () => {
  for (const scope of UNUSED_SCOPES) {
    expect(USER_SCOPES).not.toContain(scope);
  }
});
