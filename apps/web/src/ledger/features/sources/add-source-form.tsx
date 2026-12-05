import { useForm, useStore } from "@tanstack/react-form";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { SourceKind } from "@/ledger/api/contract/source";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { matchCatalog } from "@/ledger/features/sources/match-catalog";
import { SourceOption } from "@/ledger/features/sources/source-option";
import { useConnectSource } from "@/ledger/features/sources/use-connect-source";
import { useGitHubSetup } from "@/ledger/features/sources/use-github-setup";
import { useLinearSetup } from "@/ledger/features/sources/use-linear-setup";
import { LINEAR_CONNECT_PATH } from "@/ledger/queries/linear-queries";
import { sourceCatalogOptions } from "@/ledger/queries/source-queries";

export function AddSourceForm() {
  const { data } = useSuspenseQuery(sourceCatalogOptions());
  const { block } = useGitHubSetup();
  const linear = useLinearSetup();
  const catalog = [
    ...data.items.filter(
      (source) => source.kind !== "github" || block === undefined
    ),
    ...(linear.available
      ? [{ id: "cat_linear", kind: "linear" as const, name: "Linear" }]
      : []),
  ];
  const { connect, installFailed } = useConnectSource();
  const form = useForm({
    defaultValues: { query: "", kind: undefined as SourceKind | undefined },
    onSubmit: ({ value }) => {
      const { selected } = matchCatalog(catalog, value.query, value.kind);
      if (selected?.kind === "linear") {
        window.location.assign(LINEAR_CONNECT_PATH);
      } else if (selected) {
        connect({ kind: selected.kind, name: selected.name });
      }
    },
  });
  const query = useStore(form.store, (state) => state.values.query);
  const kind = useStore(form.store, (state) => state.values.kind);
  const { matches, selected } = matchCatalog(catalog, query, kind);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.Field name="query">
        {(field) => (
          <SearchBox
            className="w-full rounded-md"
            onBlur={field.handleBlur}
            onChange={(event) => field.handleChange(event.target.value)}
            placeholder="Search sources"
            value={field.state.value}
          />
        )}
      </form.Field>
      <div className="flex flex-wrap gap-2">
        {matches.map((source) => (
          <SourceOption
            key={source.id}
            onSelect={() => {
              form.setFieldValue("kind", source.kind);
              form.handleSubmit();
            }}
            selected={source.id === selected?.id}
            source={source}
          />
        ))}
      </div>
      {installFailed ? (
        <p className="text-ink-muted text-xs/4" role="alert">
          Couldn’t start setup. Try again.
        </p>
      ) : null}
    </form>
  );
}
