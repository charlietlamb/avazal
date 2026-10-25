import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  strokeWidth: 1.3,
} as const;

function Glyph({ children, ...props }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      height={14}
      viewBox="0 0 16 16"
      width={14}
      {...props}
    >
      {children}
    </svg>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <circle cx="8" cy="8" r="5.75" {...STROKE} />
      <path d="M8 5v3l2 1.5" {...STROKE} />
    </Glyph>
  );
}

export function PeopleIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <circle cx="6" cy="5.5" r="2.5" {...STROKE} />
      <path
        d="M1.5 13.5a4.5 4.5 0 0 1 9 0M11 3.5a2.5 2.5 0 0 1 0 4.5M12.5 10a4.5 4.5 0 0 1 2 3.5"
        {...STROKE}
      />
    </Glyph>
  );
}

export function CaretDownIcon(props: IconProps) {
  return (
    <Glyph height={10} width={10} {...props}>
      <path d="m4 6 4 4 4-4" {...STROKE} strokeWidth={1.5} />
    </Glyph>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M8 3.5v9M3.5 8h9" {...STROKE} strokeWidth={1.4} />
    </Glyph>
  );
}

export function TemplateIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <rect height="11" rx="1.5" width="10" x="3" y="2.5" {...STROKE} />
      <path d="M5.5 6h5M5.5 9h3" {...STROKE} />
    </Glyph>
  );
}

export function WorkflowIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M4 3v10l9-5z" {...STROKE} />
    </Glyph>
  );
}

export function AppsIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <rect height="4.5" rx="1" width="4.5" x="2.5" y="2.5" {...STROKE} />
      <rect height="4.5" rx="1" width="4.5" x="9" y="2.5" {...STROKE} />
      <rect height="4.5" rx="1" width="4.5" x="2.5" y="9" {...STROKE} />
      <rect height="4.5" rx="1" width="4.5" x="9" y="9" {...STROKE} />
    </Glyph>
  );
}

export function MoveIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M3 8h10M9 4l4 4-4 4" {...STROKE} />
    </Glyph>
  );
}

export function BellOffIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path
        d="M4 11V7a4 4 0 0 1 8 0v4l1 1.5H3zM6.5 13.5a1.5 1.5 0 0 0 3 0M2.5 2.5l11 11"
        {...STROKE}
      />
    </Glyph>
  );
}
