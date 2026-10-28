import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const line = (children: ReactNode, size = 14, defaults: IconProps = {}) =>
  function Icon(props: IconProps) {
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
        {...defaults}
        {...props}
      >
        {children}
      </svg>
    );
  };

export const UploadIcon = line(
  <path d="M8 10.5V2.5M5 5.5l3-3 3 3M3 10v2.5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V10" />
);

export const CodeIcon = line(
  <path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5" />
);

export const CanvasIcon = line(
  <>
    <rect height="11" rx="1.5" width="10" x="3" y="2.5" />
    <path d="M5.5 6h5M5.5 9h3" />
  </>
);

export const BulletListIcon = line(
  <path d="M6 4h7.5M6 8h7.5M6 12h7.5M2.5 4h.01M2.5 8h.01M2.5 12h.01" />
);

export const WorkflowIcon = line(<path d="M4 3v10l9-5z" />);

export const AppsIcon = line(
  <>
    <rect height="4.5" rx="1" width="4.5" x="2.5" y="2.5" />
    <rect height="4.5" rx="1" width="4.5" x="9" y="2.5" />
    <rect height="4.5" rx="1" width="4.5" x="2.5" y="9" />
    <rect height="4.5" rx="1" width="4.5" x="9" y="9" />
  </>
);

export const ClockIcon = line(
  <>
    <circle cx="8" cy="8" r="5.75" />
    <path d="M8 5v3l2 1.5" />
  </>
);

export const AlertIcon = line(
  <>
    <circle cx="8" cy="8" r="5.75" />
    <path d="M8 5v3.5M8 10.8h.01" />
  </>,
  12
);

export const CaretDownIcon = line(<path d="m4 6 4 4 4-4" />, 10);

const tool = (children: ReactNode) =>
  line(children, 16, { viewBox: "0 0 24 24", strokeWidth: "1.75" });

export const ComposerPlusIcon = tool(<path d="M12 5v14M5 12h14" />);

export const ComposerEmojiIcon = tool(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" />
  </>
);

export const ComposerMentionIcon = tool(
  <>
    <circle cx="12" cy="12" r="4" />
    <path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" />
  </>
);

export const ComposerMoreIcon = tool(
  <g fill="currentColor" stroke="none">
    <circle cx="5" cy="12" r="1" />
    <circle cx="12" cy="12" r="1" />
    <circle cx="19" cy="12" r="1" />
  </g>
);

const DocumentIcon = line(
  <>
    <path d="M4 1.8h5.2L12.5 5v9.2H4Z" />
    <path d="M9 2v3.2h3.3" />
  </>,
  13,
  { strokeWidth: "1.5" }
);

const ImageIcon = line(
  <>
    <rect height="11" rx="2" width="11" x="2.5" y="2.5" />
    <path d="m3 11.5 3-3 2.5 2.5 2-2 2.5 2.5" />
  </>,
  13,
  { strokeWidth: "1.5" }
);

export const COMPOSER_FILE_ICONS: Readonly<
  Record<string, typeof DocumentIcon>
> = {
  PDF: DocumentIcon,
  XLS: DocumentIcon,
  XLSX: DocumentIcon,
  CSV: DocumentIcon,
  PNG: ImageIcon,
  JPG: ImageIcon,
  JPEG: ImageIcon,
  GIF: ImageIcon,
  WEBP: ImageIcon,
};
