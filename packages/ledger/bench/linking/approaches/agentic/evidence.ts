import type { LinkInput } from "../../../../src/links/link-input";

export const eventCard = (event: LinkInput) => ({
  id: event.id,
  subject: event.subject,
  type: event.type,
  at: event.occurredAt,
  title: event.title?.slice(0, 160),
  text: event.text?.slice(0, 420),
});

const snippets = (value: unknown, fields: readonly string[]): string[] =>
  (Array.isArray(value) ? value : [value])
    .flatMap((entry) => {
      if (typeof entry === "string") {
        return [entry];
      }
      if (entry && typeof entry === "object") {
        return fields.flatMap((key) => {
          const field: unknown = Reflect.get(entry, key);
          return typeof field === "string" ? [field] : [];
        });
      }
      return [];
    })
    .slice(0, 8)
    .map((snippet) => snippet.slice(0, 200));

export const changeEvidence = (event: LinkInput) => {
  const { paths, files, changedFiles, diff, manifest, pullRequests, sha } =
    event.data ?? {};
  const fileRecords = paths ?? files ?? changedFiles;
  return {
    ...eventCard(event),
    paths: snippets(fileRecords, ["filename", "path"]),
    diff: snippets(
      diff ??
        (Array.isArray(fileRecords)
          ? fileRecords.filter((entry) => typeof entry !== "string")
          : []),
      ["patch"]
    ),
    manifest: snippets(manifest ?? pullRequests, ["subject", "sha"]),
    sha: typeof sha === "string" ? sha.slice(0, 80) : undefined,
  };
};

export type Observation =
  | ReturnType<typeof eventCard>
  | ReturnType<typeof changeEvidence>;
