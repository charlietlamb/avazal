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

const manifest = Schema.decodeUnknownSync(Manifest)(
  Bun.YAML.parse(
    await Bun.file(
      new URL("../../../infra/slack/manifest.dev.yml", import.meta.url)
    ).text()
  )
);

test("the dev manifest grants exactly the scopes we request", () => {
  expect(manifest.oauth_config.scopes.user.toSorted()).toEqual(
    USER_SCOPES.toSorted()
  );
  expect(manifest.oauth_config.scopes.user_optional.toSorted()).toEqual(
    [...OPTIONAL_USER_SCOPES].toSorted()
  );
});
