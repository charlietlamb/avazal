import type { EventData } from "@/ledger/api/contract/event";

const textOf = (value: unknown) =>
  typeof value === "string" && value !== "" ? value : undefined;

const countOf = (value: unknown) =>
  typeof value === "number" ? value : undefined;

const filesOf = (files: number | undefined) => {
  if (files === undefined) {
    return;
  }
  return files === 1 ? "1 file" : `${files} files`;
};

const diffOf = (data: EventData | undefined) => {
  const additions = countOf(data?.additions);
  const deletions = countOf(data?.deletions);
  return additions === undefined || deletions === undefined
    ? undefined
    : `+${additions} −${deletions}`;
};

const branchOf = (data: EventData | undefined) => {
  const head = textOf(data?.headRef);
  const base = textOf(data?.base);
  return head && base ? `${head} → ${base}` : head;
};

export function PullRequestMeta({
  data,
}: {
  readonly data: EventData | undefined;
}) {
  const repo = textOf(data?.repo);
  const branch = branchOf(data);
  const place = [repo, branch].filter(Boolean).join(" · ");
  const diff = [filesOf(countOf(data?.changedFiles)), diffOf(data)]
    .filter(Boolean)
    .join(" · ");
  if (place === "" && diff === "") {
    return null;
  }
  return (
    <div className="flex items-center gap-2 pr-1 pl-5.5 text-ink-faint text-xs/4">
      <span className="min-w-0 truncate" title={place}>
        {repo ? <span className="text-ink-secondary">{repo}</span> : null}
        {repo && branch ? " · " : null}
        {branch ? (
          <span className="font-mono text-ink-secondary">{branch}</span>
        ) : null}
      </span>
      {diff === "" ? null : (
        <span className="ml-auto shrink-0 pl-3 font-mono">{diff}</span>
      )}
    </div>
  );
}
