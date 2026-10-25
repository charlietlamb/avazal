import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const line = (children: ReactNode, size = 14) =>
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

export const OrderedListIcon = line(
  <path d="M6.5 4h7M6.5 8h7M6.5 12h7M2.5 3.5h1v2.5M2.5 10.5h1.5l-1.5 2h1.5" />
);

export const QuoteIcon = line(<path d="M3 3v10M6.5 4h7M6.5 8h7M6.5 12h4" />);

export const CodeBlockIcon = line(
  <>
    <rect height="11" rx="1.5" width="12" x="2" y="2.5" />
    <path d="m5.5 6.5-1.5 1.5 1.5 1.5M10.5 6.5l1.5 1.5-1.5 1.5" />
  </>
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

export const LinkChainIcon = line(
  <path d="M7 9a2.5 2.5 0 0 0 3.5 0l2-2A2.5 2.5 0 0 0 9 3.5L8 4.5M9 7a2.5 2.5 0 0 0-3.5 0l-2 2A2.5 2.5 0 0 0 7 12.5l1-1" />
);

export const TickIcon = line(<path d="m3.5 8.5 3 3 6-7" />);

export const CaretDownIcon = line(<path d="m4 6 4 4 4-4" />, 10);

export const ComposerPlusIcon = line(<path d="M8 3v10M3 8h10" />, 12);
