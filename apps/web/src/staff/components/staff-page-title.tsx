import { StaffAvatar } from "@/staff/components/staff-avatar";

export function StaffPageTitle({
  id,
  name,
  image,
  detail,
}: {
  readonly id: string;
  readonly name: string;
  readonly image: string | null;
  readonly detail?: string;
}) {
  return (
    <div className="flex items-center gap-3.5">
      <StaffAvatar id={id} image={image} name={name} size={40} />
      <div className="flex min-w-0 flex-col">
        <h2 className="wrap-anywhere min-w-0 font-semibold text-heading/7.5 text-ink tracking-[-0.02em] max-md:text-page/7">
          {name}
        </h2>
        {detail ? (
          <span className="truncate text-ink-faint text-label/4.5">
            {detail}
          </span>
        ) : null}
      </div>
    </div>
  );
}
