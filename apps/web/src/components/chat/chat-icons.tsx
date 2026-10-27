import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const glyph =
  (children: ReactNode, size = 14) =>
  (props: IconProps) => (
    <svg
      aria-hidden="true"
      height={size}
      viewBox="0 0 16 16"
      width={size}
      {...props}
    >
      {children}
    </svg>
  );

export const HashIcon = glyph(
  <path
    d="M6 2.5 4.75 13.5M11.25 2.5 10 13.5M2.75 6h11M2.25 10h11"
    strokeWidth="1.4"
    {...STROKE}
  />
);

export const LockIcon = glyph(
  <>
    <rect
      height="6.5"
      rx="1.6"
      strokeWidth="1.3"
      width="9"
      x="3.5"
      y="7"
      {...STROKE}
    />
    <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" strokeWidth="1.3" {...STROKE} />
  </>
);

export const SharedIcon = glyph(
  <>
    <rect
      height="7.5"
      rx="1.6"
      strokeWidth="1.3"
      width="7.5"
      x="2"
      y="4.5"
      {...STROKE}
    />
    <rect
      height="7.5"
      rx="1.6"
      strokeWidth="1.3"
      width="7.5"
      x="6.5"
      y="2.5"
      {...STROKE}
    />
  </>
);

export const ActivityIcon = glyph(
  <>
    <path
      d="M4.1 6.6a3.9 3.9 0 0 1 7.8 0c0 2.6.9 3.9 1.5 4.5.3.3.1.9-.4.9H3c-.5 0-.7-.6-.4-.9.6-.6 1.5-1.9 1.5-4.5Z"
      strokeWidth="1.3"
      {...STROKE}
    />
    <path d="M6.6 14.2a1.6 1.6 0 0 0 2.8 0" strokeWidth="1.3" {...STROKE} />
  </>
);

export const ThreadsIcon = glyph(
  <path
    d="M3 3.5v5a2 2 0 0 0 2 2h7.5M10 8l2.5 2.5L10 13"
    strokeWidth="1.3"
    {...STROKE}
  />
);

export const ThreadInIcon = glyph(
  <path
    d="M4 3v4.5A2.5 2.5 0 0 0 6.5 10H12m0 0-2.5-2.5M12 10l-2.5 2.5"
    strokeWidth="1.4"
    {...STROKE}
  />
);

export const BellIcon = glyph(
  <path
    d="M4.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5l1 1.5h-9ZM6.8 13.5h2.4"
    strokeWidth="1.3"
    {...STROKE}
  />
);

export const DotsIcon = glyph(
  <>
    <circle cx="4" cy="8" fill="currentColor" r="1" />
    <circle cx="8" cy="8" fill="currentColor" r="1" />
    <circle cx="12" cy="8" fill="currentColor" r="1" />
  </>
);

export const ArrowOutIcon = glyph(
  <path d="M6 3h7v7M13 3 4 12" strokeWidth="1.6" {...STROKE} />,
  10
);

export const DownloadIcon = glyph(
  <path
    d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10"
    strokeWidth="1.3"
    {...STROKE}
  />
);

export const EmojiIcon = glyph(
  <>
    <circle cx="8" cy="8" r="5.75" strokeWidth="1.3" {...STROKE} />
    <path
      d="M5.8 9.4c.5.7 1.3 1.1 2.2 1.1s1.7-.4 2.2-1.1M6 6.6h.01M10 6.6h.01"
      strokeWidth="1.3"
      {...STROKE}
    />
  </>,
  13
);

export const MentionIcon = glyph(
  <>
    <circle cx="8" cy="8" r="2.4" strokeWidth="1.3" {...STROKE} />
    <path
      d="M10.4 8v.9a1.6 1.6 0 0 0 3.1.5A5.75 5.75 0 1 0 11 12.6"
      strokeWidth="1.3"
      {...STROKE}
    />
  </>,
  13
);

export const ReplyIcon = glyph(
  <path
    d="M6.5 4 3 7.5 6.5 11M3 7.5h6.5a4 4 0 0 1 4 4V13"
    strokeWidth="1.4"
    {...STROKE}
  />,
  12
);

export const TrashIcon = glyph(
  <path
    d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1l.5-8.5"
    strokeWidth="1.4"
    {...STROKE}
  />,
  12
);

export const HeadphonesIcon = glyph(
  <>
    <path d="M3 10V8a5 5 0 0 1 10 0v2" strokeWidth="1.3" {...STROKE} />
    <rect
      height="4"
      rx="1"
      strokeWidth="1.3"
      width="2.5"
      x="2.5"
      y="9.5"
      {...STROKE}
    />
    <rect
      height="4"
      rx="1"
      strokeWidth="1.3"
      width="2.5"
      x="11"
      y="9.5"
      {...STROKE}
    />
  </>
);

export const PersonAddIcon = glyph(
  <>
    <circle cx="6.5" cy="5.5" r="2.5" strokeWidth="1.3" {...STROKE} />
    <path
      d="M2 13.5a4.5 4.5 0 0 1 9 0M12.5 5v4M10.5 7h4"
      strokeWidth="1.3"
      {...STROKE}
    />
  </>
);

export const PencilIcon = glyph(
  <path d="M10.5 2.5 13.5 5.5 6 13H3v-3z" strokeWidth="1.3" {...STROKE} />
);

export const TopicIcon = glyph(
  <path d="M3 4h10M3 8h10M3 12h6" strokeWidth="1.3" {...STROKE} />
);

export const PersonLeftIcon = glyph(
  <>
    <circle cx="6.5" cy="5.5" r="2.5" strokeWidth="1.3" {...STROKE} />
    <path
      d="M2 13.5a4.5 4.5 0 0 1 9 0M10.5 7h4"
      strokeWidth="1.3"
      {...STROKE}
    />
  </>
);

export const PinIcon = glyph(
  <path
    d="M6 2.5h4l-.5 4 2 2v1H4.5v-1l2-2zM8 9.5v4"
    strokeWidth="1.3"
    {...STROKE}
  />
);

export const ArchiveIcon = glyph(
  <>
    <rect
      height="3"
      rx="1"
      strokeWidth="1.3"
      width="11"
      x="2.5"
      y="3"
      {...STROKE}
    />
    <path
      d="M3.5 6v6.5a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V6M6.5 9h3"
      strokeWidth="1.3"
      {...STROKE}
    />
  </>
);

export const ChartIcon = glyph(
  <>
    <rect
      height="11"
      rx="2"
      strokeWidth="1.3"
      width="11"
      x="2.5"
      y="2.5"
      {...STROKE}
    />
    <path d="M5 10.5V8M8 10.5V5.5M11 10.5V7" strokeWidth="1.3" {...STROKE} />
  </>
);

export const FileIcon = glyph(
  <path d="M4 2.5h5l3 3v8H4z M9 2.5v3h3" strokeWidth="1.3" {...STROKE} />
);

export const InfoIcon = glyph(
  <>
    <circle cx="8" cy="8" r="5.5" strokeWidth="1.3" {...STROKE} />
    <path d="M8 7.2v3.6M8 5.2v.1" strokeWidth="1.4" {...STROKE} />
  </>
);

export const UnpluggedIcon = glyph(
  <path
    d="M6 2.5v3M10 2.5v3M4.5 5.5h7v2.5a3.5 3.5 0 0 1-7 0zM8 11.5v2M2.5 2.5l11 11"
    strokeWidth="1.3"
    {...STROKE}
  />,
  18
);

export const CheckIcon = glyph(
  <path d="m3.5 8.5 3 3 6-7" strokeWidth="1.3" {...STROKE} />
);

export const SmallCheckIcon = glyph(
  <path d="m3.5 8.5 3 3 6-7" strokeWidth="1.6" {...STROKE} />,
  11
);

export const SearchIcon = glyph(
  <>
    <circle cx="7" cy="7" r="4.5" strokeWidth="1.3" {...STROKE} />
    <path d="m10.5 10.5 3 3" strokeWidth="1.3" {...STROKE} />
  </>
);

export const CommentIcon = glyph(
  <path
    d="M3 3.5h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H8l-3 2.5v-2.5H3a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1z"
    strokeWidth="1.3"
    {...STROKE}
  />,
  16
);

export const ForwardIcon = glyph(
  <path
    d="M9.5 4 13 7.5 9.5 11M13 7.5H6.5a4 4 0 0 0-4 4V13"
    strokeWidth="1.3"
    {...STROKE}
  />,
  16
);

export const ReactIcon = glyph(
  <>
    <circle cx="8" cy="8" r="5.75" strokeWidth="1.3" {...STROKE} />
    <path
      d="M5.8 9.5a2.8 2.8 0 0 0 4.4 0M6 6.5h.01M10 6.5h.01"
      strokeWidth="1.3"
      {...STROKE}
    />
  </>,
  16
);

export const MoreIcon = glyph(
  <path d="M4 8h.01M8 8h.01M12 8h.01" strokeWidth="2" {...STROKE} />,
  16
);

export const AddReactionIcon = glyph(
  <>
    <circle cx="7.5" cy="8.5" r="5" strokeWidth="1.3" {...STROKE} />
    <path
      d="M5.5 9.8a2.5 2.5 0 0 0 4 0M5.8 7.2h.01M9.2 7.2h.01M13 1.5v3M11.5 3h3"
      strokeWidth="1.3"
      {...STROKE}
    />
  </>
);

export const UnreadIcon = glyph(
  <>
    <circle cx="8" cy="8" r="5.75" strokeWidth="1.3" {...STROKE} />
    <circle cx="8" cy="8" fill="currentColor" r="1.5" />
  </>
);

export const LinkIcon = glyph(
  <path
    d="M7 9a2.5 2.5 0 0 0 3.5 0l2-2A2.5 2.5 0 0 0 9 3.5L8 4.5M9 7a2.5 2.5 0 0 0-3.5 0l-2 2A2.5 2.5 0 0 0 7 12.5l1-1"
    strokeWidth="1.3"
    {...STROKE}
  />
);

export const CopyIcon = glyph(
  <>
    <rect
      height="8"
      rx="1.5"
      strokeWidth="1.3"
      width="8"
      x="5.5"
      y="5.5"
      {...STROKE}
    />
    <path
      d="M10.5 3.5V3A1.5 1.5 0 0 0 9 1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5"
      strokeWidth="1.3"
      {...STROKE}
    />
  </>
);

export const LeaveIcon = glyph(
  <path
    d="M6 3H3.5A1 1 0 0 0 2.5 4v8a1 1 0 0 0 1 1H6M10 5l3 3-3 3M13 8H6"
    strokeWidth="1.3"
    {...STROKE}
  />
);

export const PaperPlaneIcon = glyph(
  <path
    d="M13.5 2.5 7 9M13.5 2.5 9.5 13.5 7 9 2.5 6.5Z"
    strokeWidth="1.3"
    {...STROKE}
  />
);

export const BookmarkIcon = glyph(
  <path d="M4.5 2.5h7v11L8 11l-3.5 2.5Z" strokeWidth="1.3" {...STROKE} />
);

export const SaveForLaterIcon = glyph(
  <path d="M4.5 2.5h7v11L8 11l-3.5 2.5Z" strokeWidth="1.3" {...STROKE} />,
  16
);

export const CompleteIcon = glyph(
  <path d="m3.5 8.5 3 3 6-7" strokeWidth="1.5" {...STROKE} />
);

export const ReminderIcon = glyph(
  <>
    <circle cx="8" cy="8" r="5.75" strokeWidth="1.3" {...STROKE} />
    <path d="M8 5v3.2l2 1.3" strokeWidth="1.3" {...STROKE} />
  </>,
  12
);

export const JumpUpIcon = glyph(
  <path d="M8 13V3M4 7l4-4 4 4" strokeWidth="1.5" {...STROKE} />,
  12
);

export const GlobeIcon = glyph(
  <>
    <circle cx="8" cy="8" r="5.75" strokeWidth="1.3" {...STROKE} />
    <path
      d="M2.5 8h11M8 2.25c1.6 1.6 2.4 3.5 2.4 5.75S9.6 12.15 8 13.75M8 2.25C6.4 3.85 5.6 5.75 5.6 8s.8 4.15 2.4 5.75"
      strokeWidth="1.3"
      {...STROKE}
    />
  </>
);

export const EyeIcon = glyph(
  <>
    <path
      d="M1.75 8S4 3.75 8 3.75 14.25 8 14.25 8 12 12.25 8 12.25 1.75 8 1.75 8Z"
      strokeWidth="1.3"
      {...STROKE}
    />
    <circle cx="8" cy="8" r="2" strokeWidth="1.3" {...STROKE} />
  </>
);

export const PendingIcon = glyph(
  <>
    <circle cx="8" cy="8" r="5.75" strokeWidth="1.3" {...STROKE} />
    <path d="M8 5v3.2l2 1.3" strokeWidth="1.3" {...STROKE} />
  </>
);

export const BellOffIcon = glyph(
  <path
    d="M4.5 10.5V7a3.5 3.5 0 0 1 5.6-2.8M11.5 7v3.5l1 1.5H6M6.8 13.5h2.4M2.5 2.5l11 11"
    strokeWidth="1.3"
    {...STROKE}
  />
);

export const ChevronRightIcon = glyph(
  <path d="m6 4 4 4-4 4" strokeWidth="1.5" {...STROKE} />,
  12
);
