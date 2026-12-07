import type { CSSProperties, ReactNode } from "react";

const GITHUB =
  "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12";
const LINEAR =
  "M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z";
const MERGED_PATH = "M4.5 5.1v5.8M4.5 5.4c0 2.2 2 3.6 5.4 3.6";

interface Palette {
  readonly avatar: string;
  readonly avatarInk: string;
  readonly border: string;
  readonly chip: string;
  readonly faint: string;
  readonly icon: string;
  readonly ink: string;
  readonly line: string;
  readonly muted: string;
  readonly panel: string;
  readonly secondary: string;
  readonly subtle: string;
  readonly success: string;
  readonly successRing: string;
}

const DARK: Palette = {
  avatar: "var(--color-avatar-rose)",
  avatarInk: "var(--color-avatar-ink)",
  border: "var(--color-border)",
  chip: "var(--color-chip)",
  faint: "var(--color-ink-faint)",
  icon: "var(--color-icon)",
  ink: "var(--color-ink)",
  line: "var(--color-line-strong)",
  muted: "var(--color-ink-muted)",
  panel: "var(--color-panel)",
  secondary: "var(--color-ink-secondary)",
  subtle: "var(--color-ink-subtle)",
  success: "var(--color-success)",
  successRing: "color-mix(in srgb, var(--color-success) 18%, transparent)",
};

const LIGHT: Palette = {
  avatar: "#B44D45",
  avatarInk: "#FFFFFF",
  border: "#00000014",
  chip: "#0000000B",
  faint: "#74747C",
  icon: "#85858D",
  ink: "#17171A",
  line: "#00000024",
  muted: "#6B6B73",
  panel: "#FFFFFF",
  secondary: "#3F3F46",
  subtle: "#ABABB2",
  success: "#10B981",
  successRing: "rgb(16 185 129 / 18%)",
};

const SANS = '"Inter", system-ui, sans-serif';
const MONO = '"Geist Mono", system-ui, sans-serif';
const ONE_LINE: CSSProperties = {
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "pre",
};

const Merged = ({ color, size }: { color: string; size: number }) => (
  <svg height={size} viewBox="0 0 16 16" width={size}>
    <circle cx="4.5" cy="3.5" fill="none" r="1.6" stroke={color} strokeWidth="1.5" />
    <circle cx="4.5" cy="12.5" fill="none" r="1.6" stroke={color} strokeWidth="1.5" />
    <circle cx="11.5" cy="9" fill="none" r="1.6" stroke={color} strokeWidth="1.5" />
    <path d={MERGED_PATH} fill="none" stroke={color} strokeWidth="1.5" />
  </svg>
);

const Row = ({
  p,
  time,
  first = false,
  last = false,
  actor,
  logo,
  children,
}: {
  p: Palette;
  time: string;
  first?: boolean;
  last?: boolean;
  actor: ReactNode;
  logo: string;
  children?: ReactNode;
}) => (
  <div style={{ display: "flex" }}>
    <div style={{ width: 84, flexShrink: 0, paddingTop: 10, color: p.subtle, fontFamily: SANS, fontSize: 12, lineHeight: "16px", fontFeatureSettings: '"tnum"' }}>
      {time}
    </div>
    <div style={{ width: 20, flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ width: 1, height: 14, flexShrink: 0, background: first ? undefined : p.line }} />
      <div style={{ width: 8, height: 8, flexShrink: 0, borderRadius: 4, ...(last ? { background: p.success, boxShadow: `${p.successRing} 0 0 0 3px` } : { background: p.panel, boxShadow: `${p.subtle} 0 0 0 1.5px inset` }) }} />
      <div style={{ width: 1, flexGrow: 1, background: last ? undefined : p.line }} />
    </div>
    <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, flexBasis: 0, minWidth: 0, padding: "6px 0 16px 14px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, height: 24 }}>
        <svg height="14" viewBox="0 0 24 24" width="14">
          <path d={logo} fill={p.ink} />
        </svg>
        {logo === GITHUB ? (
          <div style={{ marginLeft: 3, width: 18, height: 18, borderRadius: 5, background: p.avatar, color: p.avatarInk, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SANS, fontSize: 9, fontWeight: 600, lineHeight: "12px" }}>
            u
          </div>
        ) : (
          <div style={{ marginLeft: 3, width: 18, height: 18 }} />
        )}
        <div style={{ ...ONE_LINE, flexGrow: 1, color: p.muted, fontFamily: SANS, fontSize: 14, lineHeight: "20px" }}>
          {actor}
        </div>
      </div>
      {children}
    </div>
  </div>
);

const Card = ({ p }: { p: Palette }) => (
  <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 4, padding: "10px 8px 10px 12px", borderRadius: 8, boxShadow: `${p.border} 0 0 0 1px inset` }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8, height: 24 }}>
      <Merged color={p.ink} size={14} />
      <div style={{ ...ONE_LINE, flexGrow: 1, flexBasis: 0, color: p.ink, fontFamily: SANS, fontSize: 13, fontWeight: 500, lineHeight: "18px" }}>
        Log footer stays below the last row in production builds
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 5, height: 20, padding: "0 7px 0 6px", borderRadius: 6, background: p.chip, flexShrink: 0 }}>
        <Merged color={p.secondary} size={12} />
        <div style={{ color: p.secondary, fontFamily: SANS, fontSize: 12, fontWeight: 500, lineHeight: "16px" }}>Merged</div>
      </div>
      <div style={{ width: 24, height: 24, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <svg height="12" viewBox="0 0 16 16" width="12">
          <path d="M5.5 3.5h7v7M12.5 3.5l-9 9" fill="none" stroke={p.icon} strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
        </svg>
      </div>
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "0 4px 0 22px", color: p.faint, fontFamily: SANS, fontSize: 12, lineHeight: "16px" }}>
      <div style={ONE_LINE}>
        <span style={{ color: p.secondary }}>charlietlamb/avazal</span> ·{" "}
        <span style={{ color: p.secondary, fontFamily: MONO }}>log-footer-overlap → main</span>
      </div>
      <div style={{ marginLeft: "auto", paddingLeft: 12, flexShrink: 0, fontFamily: MONO }}>3 files · +46 −13</div>
    </div>
  </div>
);

const Phrase = ({ p, parts }: { p: Palette; parts: readonly [string, "ink" | "muted" | "mono"][] }) => (
  <>
    <span style={{ color: p.ink, fontWeight: 500 }}>usehoplite[bot]</span>
    {parts.map(([text, tone]) => (
      <span key={text}>
        {" "}
        <span style={{ color: tone === "muted" ? p.muted : p.ink, ...(tone === "mono" ? { fontFamily: MONO, fontSize: 13 } : {}) }}>{text}</span>
      </span>
    ))}
  </>
);

const Panel = ({ p, theme }: { p: Palette; theme: string }) => (
  <div data-board={theme} style={{ width: 712, display: "flex", flexDirection: "column", padding: "36px 40px 24px", borderRadius: 12, background: p.panel, boxShadow: `${p.border} 0 0 0 1px inset` }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <svg height="14" viewBox="0 0 24 24" width="14">
        <path d={LINEAR} fill={p.ink} />
      </svg>
      <div style={{ color: p.muted, fontFamily: SANS, fontSize: 13, fontWeight: 500, lineHeight: "18px" }}>ENG-431</div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, height: 20, marginLeft: 4, padding: "0 6px", borderRadius: 6, background: p.chip }}>
        <div style={{ width: 6, height: 6, borderRadius: 3, background: p.success }} />
        <div style={{ color: p.secondary, fontFamily: SANS, fontSize: 12, fontWeight: 500, lineHeight: "16px" }}>Shipped</div>
      </div>
    </div>
    <div style={{ marginTop: 10, color: p.ink, fontFamily: SANS, fontSize: 23, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: "30px" }}>
      Log footer stays below the last row
    </div>
    <div style={{ display: "flex", flexDirection: "column", paddingTop: 18 }}>
      <Row actor={<Phrase p={p} parts={[["opened pull request", "muted"], ["#1473", "ink"]]} />} first logo={GITHUB} p={p} time="Sun 22:08">
        <Card p={p} />
      </Row>
      <Row actor={<Phrase p={p} parts={[["pushed 2 commits to", "muted"], ["#1473", "ink"]]} />} logo={GITHUB} p={p} time="Sun 22:19" />
      <Row actor={<Phrase p={p} parts={[["merged", "muted"], ["#1473", "ink"], ["into", "muted"], ["main", "mono"], ["as", "muted"], ["8f675d1", "mono"]]} />} logo={GITHUB} p={p} time="Sun 22:24" />
      <Row
        actor={
          <>
            <span style={{ color: p.ink, fontWeight: 500 }}>Vercel</span> deployed <span style={{ color: p.ink }}>avazal-web</span> to{" "}
            <span style={{ color: p.ink }}>production</span>
          </>
        }
        last
        logo="M12 2.5 23 21.5H1Z"
        p={p}
        time="Sun 22:27"
      />
    </div>
  </div>
);

export default function Board() {
  return (
    <div style={{ display: "flex", gap: 24, padding: 24, background: "#808080", width: "fit-content", WebkitFontSmoothing: "antialiased" }}>
      <Panel p={DARK} theme="dark" />
      <Panel p={LIGHT} theme="light" />
    </div>
  );
}
