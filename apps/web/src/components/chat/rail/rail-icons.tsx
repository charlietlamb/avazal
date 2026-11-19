import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function RailGlyph({
  children,
  size = 17,
  ...props
}: IconProps & { readonly size?: number; readonly children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.3"
      viewBox="0 0 16 16"
      width={size}
      {...props}
    >
      {children}
    </svg>
  );
}

export function RailHomeIcon({
  filled,
  ...props
}: IconProps & { readonly filled: boolean }) {
  return (
    <RailGlyph {...props}>
      <path
        d="M2.6 7.1 8 2.6l5.4 4.5v5.8a.9.9 0 0 1-.9.9H10V10.2H6v3.6H3.5a.9.9 0 0 1-.9-.9Z"
        fill={filled ? "currentColor" : "none"}
      />
    </RailGlyph>
  );
}

export function RailBellIcon({
  filled,
  ...props
}: IconProps & { readonly filled: boolean }) {
  return (
    <RailGlyph {...props}>
      <path
        d="M4.1 6.6a3.9 3.9 0 0 1 7.8 0c0 2.6.9 3.9 1.5 4.5.3.3.1.9-.4.9H3c-.5 0-.7-.6-.4-.9.6-.6 1.5-1.9 1.5-4.5Z"
        fill={filled ? "currentColor" : "none"}
      />
      <path d="M6.6 14.2a1.6 1.6 0 0 0 2.8 0" />
    </RailGlyph>
  );
}

export function RailMailIcon(props: IconProps) {
  return (
    <RailGlyph {...props}>
      <rect height="9.6" rx="2" width="12.4" x="1.8" y="3.2" />
      <path d="M2.4 4.6 8 8.8l5.6-4.2" />
    </RailGlyph>
  );
}

export function RailCalendarIcon({
  day,
  ...props
}: IconProps & { readonly day: number }) {
  return (
    <RailGlyph {...props}>
      <rect height="11.4" rx="2.6" width="12.2" x="1.9" y="2.6" />
      <path d="M1.9 6h12.2M5.3 1.3v2.6M10.7 1.3v2.6" />
      <text
        fill="currentColor"
        fontSize="5.4"
        fontWeight="600"
        stroke="none"
        textAnchor="middle"
        x="8"
        y="12.2"
      >
        {day}
      </text>
    </RailGlyph>
  );
}

export function RailFileIcon(props: IconProps) {
  return (
    <RailGlyph {...props}>
      <path d="M9.2 1.9H4.6a1.2 1.2 0 0 0-1.2 1.2v9.8a1.2 1.2 0 0 0 1.2 1.2h6.8a1.2 1.2 0 0 0 1.2-1.2V5.3Z" />
      <path d="M9.2 1.9v3.4h3.4M5.9 8.6h4.2M5.9 11h4.2" />
    </RailGlyph>
  );
}

export function RailAgentsIcon(props: IconProps) {
  return (
    <RailGlyph {...props}>
      <rect height="10.8" rx="2.4" width="12.2" x="1.9" y="2.6" />
      <path d="M5 6.3 7.1 8 5 9.7M8.6 9.9h2.6" />
    </RailGlyph>
  );
}

export function RailMoonIcon(props: IconProps) {
  return (
    <RailGlyph size={15} {...props}>
      <path d="M13 9.6A5.5 5.5 0 0 1 6.4 3a5.5 5.5 0 1 0 6.6 6.6Z" />
    </RailGlyph>
  );
}
