import type { ReactNode } from "react";
import {
  type GlyphProps,
  ROUND_STROKE,
  strokeGlyph,
} from "@/components/shell/stroke-glyph";

const glyph = (children: ReactNode) => strokeGlyph(children, 14);

const LINE = { ...ROUND_STROKE, strokeWidth: "1.4" } as const;

export const MessagesGlyph = glyph(
  <path
    d="M2.5 4a1.5 1.5 0 0 1 1.5-1.5h8A1.5 1.5 0 0 1 13.5 4v5.5A1.5 1.5 0 0 1 12 11H7l-3 2.5V11a1.5 1.5 0 0 1-1.5-1.5z"
    {...LINE}
  />
);

export const ChannelGlyph = glyph(
  <path d="M6 2.5 4.5 13.5M11.5 2.5 10 13.5M2.5 5.75h11M2 10.25h11" {...LINE} />
);

export const PrivateChannelGlyph = glyph(
  <>
    <rect height="6.5" rx="1.5" width="9" x="3.5" y="7" {...LINE} />
    <path d="M5.5 7V5.5a2.5 2.5 0 0 1 5 0V7" {...LINE} />
  </>
);

export const PersonGlyph = glyph(
  <>
    <circle cx="8" cy="5.5" r="2.75" {...LINE} />
    <path d="M3 13.5c.6-2.4 2.6-3.75 5-3.75s4.4 1.35 5 3.75" {...LINE} />
  </>
);

export const ScheduleGlyph = glyph(
  <>
    <circle cx="8" cy="8" r="5.5" {...LINE} />
    <path d="M8 5v3l2 1.5" {...LINE} />
  </>
);

export const CalendarGlyph = glyph(
  <>
    <rect height="10.5" rx="1.5" width="11" x="2.5" y="3" {...LINE} />
    <path d="M2.5 6.5h11M5.5 1.75v2.5M10.5 1.75v2.5" {...LINE} />
  </>
);

export const FitsGlyph = glyph(
  <path d="M2.5 3.5h11l-4.2 5v4l-2.6 1.2V8.5z" {...LINE} />
);

export const RemoveGlyph = glyph(
  <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" {...LINE} />
);

export const PullRequestGlyph = glyph(
  <>
    <circle cx="4.5" cy="3.5" r="1.5" {...LINE} />
    <circle cx="4.5" cy="12.5" r="1.5" {...LINE} />
    <circle cx="11.5" cy="12.5" r="1.5" {...LINE} />
    <path
      d="M4.5 5v6M11.5 11V6.5a2 2 0 0 0-2-2H7M8.5 3 7 4.5 8.5 6"
      {...LINE}
    />
  </>
);

export const IssueGlyph = glyph(
  <>
    <circle cx="8" cy="8" r="5.5" {...LINE} />
    <circle cx="8" cy="8" r="1" {...LINE} fill="currentColor" />
  </>
);

export const RepositoryGlyph = glyph(
  <path
    d="M3.5 12.5V3a1 1 0 0 1 1-1h8v9.5h-8a1 1 0 0 0-1 1Zm0 0a1 1 0 0 0 1 1h8"
    {...LINE}
  />
);

export const BranchGlyph = glyph(
  <>
    <circle cx="5" cy="4" r="1.5" {...LINE} />
    <circle cx="5" cy="12" r="1.5" {...LINE} />
    <circle cx="11" cy="6" r="1.5" {...LINE} />
    <path d="M5 5.5v5M11 7.5c0 2-2 2.5-6 3" {...LINE} />
  </>
);

export const DeployGlyph = glyph(
  <path d="M8 10.5V2.5M4.5 6 8 2.5 11.5 6M3 13.5h10" {...LINE} />
);

export const LabelGlyph = glyph(
  <>
    <path
      d="M2.5 3.5v4l6 6a1 1 0 0 0 1.4 0l3.6-3.6a1 1 0 0 0 0-1.4l-6-6h-4a1 1 0 0 0-1 1Z"
      {...LINE}
    />
    <circle cx="5.5" cy="5.5" r="1" {...LINE} />
  </>
);

export const BotGlyph = glyph(
  <>
    <rect height="8" rx="2" width="10" x="3" y="5" {...LINE} />
    <path d="M8 5V2.75M6 9h.01M10 9h.01" {...LINE} />
  </>
);

export const AddGlyph = (props: GlyphProps) => (
  <svg aria-hidden="true" height={12} viewBox="0 0 16 16" width={12} {...props}>
    <path d="M8 3.5v9M3.5 8h9" {...ROUND_STROKE} strokeWidth="1.6" />
  </svg>
);

export const SearchGlyph = (props: GlyphProps) => (
  <svg aria-hidden="true" height={13} viewBox="0 0 16 16" width={13} {...props}>
    <circle cx="7" cy="7" r="4.5" {...ROUND_STROKE} strokeWidth="1.5" />
    <path d="m10.5 10.5 3 3" {...ROUND_STROKE} strokeWidth="1.5" />
  </svg>
);

export const SlackLogo = (props: GlyphProps) => (
  <svg aria-hidden="true" height={14} viewBox="0 0 24 24" width={14} {...props}>
    <path
      d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z"
      fill="#E01E5A"
    />
    <path
      d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z"
      fill="#36C5F0"
    />
    <path
      d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z"
      fill="#2EB67D"
    />
    <path
      d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z"
      fill="#ECB22E"
    />
  </svg>
);

export const GithubLogo = (props: GlyphProps) => (
  <svg aria-hidden="true" height={14} viewBox="0 0 24 24" width={14} {...props}>
    <path
      d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
      fill="currentColor"
    />
  </svg>
);
