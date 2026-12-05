import { useForm, useStore } from "@tanstack/react-form";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { SourceKind } from "@/ledger/api/contract/source";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { matchCatalog } from "@/ledger/features/sources/match-catalog";
import { SourceOption } from "@/ledger/features/sources/source-option";
import { useCreateSource } from "@/ledger/features/sources/use-create-source";
import { sourceCatalogOptions } from "@/ledger/queries/source-queries";

export function AddSourceForm() {
  const { data } = useSuspenseQuery(sourceCatalogOptions());
  const create = useCreateSource();
  const form = useForm({
    defaultValues: { query: "", kind: undefined as SourceKind | undefined },
    onSubmit: async ({ value }) => {
      const { selected } = matchCatalog(data.items, value.query, value.kind);
      if (selected) {
        await create.mutateAsync({ kind: selected.kind, name: selected.name });
      }
    },
  });
  const query = useStore(form.store, (state) => state.values.query);
  const kind = useStore(form.store, (state) => state.values.kind);
  const { matches, selected } = matchCatalog(data.items, query, kind);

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
    </form>
  );
}
