export function FolderViewHeader({ title }: { readonly title: string }) {
  return (
    <h2 className="pl-2.5 font-medium text-[13px] text-ink leading-4">
      {title}
    </h2>
  );
}
