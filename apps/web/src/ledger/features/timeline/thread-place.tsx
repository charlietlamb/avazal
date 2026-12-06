export function ThreadPlace({ name }: { readonly name: string | undefined }) {
  return name === undefined ? null : (
    <>
      in <span className="font-medium text-ink-body">{`# ${name}`}</span>
    </>
  );
}
