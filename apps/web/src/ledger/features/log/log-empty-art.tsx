const illustrations = {
  setup: (
    <>
      <g fill="var(--fill-card)" stroke="var(--line-strong)">
        <rect height="42" rx="8" width="34" x="23" y="43" />
        <rect height="82" rx="10" width="106" x="75" y="23" />
      </g>
      <path
        d="M57 64h18m106 0h26m-117-22h76m-76 44h76"
        stroke="var(--ink-ghost)"
        strokeDasharray="2 4"
      />
      <path d="M33 64h14m-7-7v14" stroke="var(--ink-muted)" strokeWidth="1.5" />
      <circle
        cx="128"
        cy="64"
        fill="var(--raised)"
        r="16"
        stroke="var(--ink-subtle)"
      />
      <path
        d="M119 64h5l3-6 3 11 3-5h4"
        stroke="var(--ink-muted)"
        strokeWidth="1.5"
      />
      <circle
        cx="207"
        cy="64"
        fill="var(--panel)"
        r="3"
        stroke="var(--ink-ghost)"
      />
      <path
        d="M88 32h8m64 64h8m24-59v8m-4-4h8M64 87v8m-4-4h8"
        stroke="var(--ink-subtle)"
      />
    </>
  ),
  quiet: (
    <>
      <rect
        fill="var(--fill-card)"
        height="76"
        rx="10"
        stroke="var(--line-strong)"
        width="156"
        x="38"
        y="26"
      />
      <path
        d="M56 46h120M56 64h120M56 82h120M68 38v52m24-52v52m24-52v52m24-52v52m24-52v52"
        stroke="var(--ink-ghost)"
        strokeDasharray="1 4"
        strokeOpacity=".75"
      />
      <path
        d="M26 64h37m106 0h37"
        stroke="var(--ink-subtle)"
        strokeDasharray="2 4"
      />
      <path d="M68 64h96" stroke="var(--ink-muted)" strokeWidth="1.5" />
      <circle
        cx="68"
        cy="64"
        fill="var(--panel)"
        r="3"
        stroke="var(--ink-subtle)"
      />
      <circle
        cx="164"
        cy="64"
        fill="var(--panel)"
        r="3"
        stroke="var(--ink-muted)"
      />
      <path
        d="M48 35h6m124 58h6m19-51v8m-4-4h8M29 80v8m-4-4h8"
        stroke="var(--ink-subtle)"
      />
    </>
  ),
  filtered: (
    <>
      <rect
        fill="var(--fill-card)"
        height="68"
        rx="10"
        stroke="var(--line-strong)"
        width="176"
        x="28"
        y="30"
      />
      <path
        d="M42 47h59m-59 17h49m-49 17h59m44-34h45m-40 17h40m-45 17h45"
        stroke="var(--ink-ghost)"
        strokeDasharray="2 4"
      />
      <circle
        cx="118"
        cy="62"
        r="31"
        stroke="var(--ink-ghost)"
        strokeDasharray="2 5"
      />
      <path d="m135 79 17 17" stroke="var(--ink-subtle)" strokeWidth="6" />
      <path d="m135 79 17 17" stroke="var(--raised)" strokeWidth="4" />
      <circle
        cx="118"
        cy="62"
        fill="var(--raised)"
        r="22"
        stroke="var(--ink-subtle)"
      />
      <path
        d="M107 62h22m-19-7h16m-16 14h16"
        stroke="var(--ink-muted)"
        strokeWidth="1.5"
      />
      <circle
        cx="114"
        cy="55"
        fill="var(--raised)"
        r="2.5"
        stroke="var(--ink-muted)"
      />
      <circle
        cx="122"
        cy="69"
        fill="var(--raised)"
        r="2.5"
        stroke="var(--ink-muted)"
      />
      <path d="M19 45v8m-4-4h8m191 24v8m-4-4h8" stroke="var(--ink-subtle)" />
    </>
  ),
} as const;

export function LogEmptyArt({
  kind,
}: {
  readonly kind: keyof typeof illustrations;
}) {
  return (
    <svg
      aria-hidden="true"
      className="h-auto max-w-full shrink-0"
      fill="none"
      focusable="false"
      height="128"
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 232 128"
      width="232"
    >
      {illustrations[kind]}
    </svg>
  );
}
