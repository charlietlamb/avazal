import { KeyTiles } from "@/components/mail/key-tiles";
import { bindingsByGroup, type CommandId, type KeyGroup } from "@/mail/keymap";

const UNLISTED: ReadonlySet<CommandId> = new Set(["menu.close", "help.close"]);

export function ShortcutsGroup({ group }: { readonly group: KeyGroup }) {
  const bindings = bindingsByGroup(group).filter(
    (binding) => !UNLISTED.has(binding.id)
  );
  if (bindings.length === 0) {
    return null;
  }
  return (
    <section className="flex flex-col px-1.5">
      <h3 className="px-3.5 pt-3 pb-1.5 text-ink-faint text-xs leading-4">
        {group}
      </h3>
      <dl className="flex flex-col">
        {bindings.map((binding) => (
          <div
            className="flex h-8 items-center justify-between gap-3 px-3.5"
            key={binding.id}
          >
            <dt className="truncate text-[13px] text-ink-secondary leading-4">
              {binding.label}
            </dt>
            <dd className="shrink-0">
              <KeyTiles keys={[binding.keys]} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
