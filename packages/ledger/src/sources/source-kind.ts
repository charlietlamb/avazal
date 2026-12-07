import { Option, Schema } from "effect";

export const SourceKind = Schema.Literal("generic", "github", "slack");
export type SourceKind = typeof SourceKind.Type;

export const GITHUB_APP_KIND = "github_app";

const STORED_AS: Readonly<Record<string, SourceKind>> = {
  [GITHUB_APP_KIND]: "github",
};

const isSourceKind = Schema.is(SourceKind);

export const adapterKind = (stored: string): Option.Option<SourceKind> =>
  Option.orElse(Option.fromNullable(STORED_AS[stored]), () =>
    Option.liftPredicate(stored, isSourceKind)
  );

export const StoredSourceKind = Schema.transform(Schema.String, SourceKind, {
  strict: true,
  decode: (stored) =>
    Option.getOrElse(adapterKind(stored), (): SourceKind => "generic"),
  encode: (kind) => kind,
});
