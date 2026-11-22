const font = 'system-ui, sans-serif'
const mono = "'JetBrains Mono', ui-monospace, monospace"
const HASH = 'M6.25 2.5L4.75 13.5M11.25 2.5L9.75 13.5M2.5 6h11M2 10h11'
const BELL = 'M4 11.5V7a4 4 0 0 1 8 0v4.5l1 1H3l1-1ZM6.5 14h3'
const BUBBLE = 'M2.5 4a1.5 1.5 0 0 1 1.5-1.5h8A1.5 1.5 0 0 1 13.5 4v6a1.5 1.5 0 0 1-1.5 1.5H6l-3.5 2.5V4Z'
const PDF = 'M4 1.8h5.2L12.5 5v9.2H4Z M9 2v3.2h3.3'

const dark = {
  shell: '#000000', pane: '#141415', paneShadow: '#FFFFFF14 0px 0px 0px 0.5px inset',
  strong: '#ECECEE', body: '#D4D4D7', muted: '#A8A8AD', faint: '#8A8A8F', time: '#6A6A6C', icon: '#8A8A8F',
  activeBg: '#FFFFFF12', railActive: '#FFFFFF17', badgeBg: '#ECECEE', badgeFg: '#000000', badgeRing: '#000000',
  logoBg: '#ECECEE', logoRing: '#000000', grip: '#6A6A6C', hairline: '#FFFFFF14', rule: '#FFFFFF0F', avatarRing: '#141415',
  replies: '#E4E4E6', mention: '#1D9BD1',
  codeBg: '#FFFFFF08', codeRing: '#FFFFFF14', codeSel: '#C9A2F5', codeProp: '#7DC4E4', codeNum: '#F2B880', codeVar: '#9CD08F', ringPx: '0.5px',
  fileBg: '#FFFFFF0A', fileRing: '#FFFFFF0F', fileIcon: '#F26D6D', fileName: '#E4E4E6',
  card: '#1C1C1E', cardShadow: '#FFFFFF2E 0px 0px 0px 0.5px inset, #FFFFFF0D 0px 1px 0px inset, #00000099 0px 0px 0px 0.5px, #FFFFFF0A 0px 0px 0px 3px',
  tool: '#A8A8AD', plusBg: '#FFFFFF0F', dots: ['#A8A8AD', '#6A6A6C', '#8A8A8F'],
  focusVerb: 'brightens', unreadCount: '#A8A8AD',
}
const light = {
  shell: '#F7F7F8', pane: '#FFFFFF', paneShadow: '#00000014 0px 0px 0px 0.5px inset, #0F172A0A 0px 1px 2px',
  strong: '#17171A', body: '#2A2A2F', muted: '#6B6B73', faint: '#74747C', time: '#74747C', icon: '#8A8A8F',
  activeBg: '#0000000E', railActive: '#00000010', badgeBg: '#17171A', badgeFg: '#FFFFFF', badgeRing: '#F7F7F8',
  logoBg: '#17171A', logoRing: '#FFFFFF', grip: '#ABABB2', hairline: '#00000014', rule: '#0000000F', avatarRing: '#FFFFFF',
  replies: '#2A2A2F', mention: '#1264A3',
  codeBg: '#00000006', codeRing: '#00000014', codeSel: '#7C3AED', codeProp: '#0369A1', codeNum: '#B45309', codeVar: '#15803D', ringPx: '1px',
  fileBg: '#00000009', fileRing: '#0000000F', fileIcon: '#DC2626', fileName: '#2A2A2F',
  card: '#FFFFFF', cardShadow: '#0F172A2E 0px 0px 0px 1px inset, #0F172A0A 0px 0px 0px 3px',
  tool: '#6B6B73', plusBg: '#0000000B', dots: ['#6B6B73', '#ABABB2', '#8A8A8F'],
  focusVerb: 'darkens', unreadCount: '#6B6B73',
}

const Icon = ({ d, size = 16, color, width = 1.4, cap = 'round', join }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" style={{ display: 'inline-block', flexShrink: 0 }}>
    <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap={cap} strokeLinejoin={join} />
  </svg>
)
const center = (size, extra = {}) => ({ alignItems: 'center', justifyContent: 'center', display: 'flex', flexShrink: 0, width: size, height: size, ...extra })
const text = (size, lh, color, weight = 400, extra = {}) => ({ fontFamily: font, fontSize: size, lineHeight: `${lh}px`, color, fontWeight: weight, ...extra })
const navText = (t, active, bold) => text(13, 18, active ? t.strong : t.muted, bold ? 600 : 500, { letterSpacing: '-0.006em', flexGrow: 1 })

const Tab = ({ t, d, label, active }) => (
  <div style={{ height: 28, width: 168, display: 'flex', alignItems: 'center', gap: 8, padding: '0 10px', borderRadius: 8, flexShrink: 0, boxSizing: 'border-box', background: active ? t.activeBg : 'transparent' }}>
    <Icon d={d} size={14} color={active ? t.muted : t.icon} />
    <div style={text(13, 18, active ? t.strong : t.muted, 500, { letterSpacing: '-0.006em' })}>{label}</div>
  </div>
)

const TitleBar = ({ t }) => (
  <div style={{ display: 'flex', alignItems: 'center', height: 40, flexShrink: 0 }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', width: 300, height: 40, paddingRight: 8, gap: 4, position: 'relative', boxSizing: 'border-box' }}>
      <div style={center(28)}><Icon d="M10 3L5 8l5 5" color="#A8A8AD" join="round" /></div>
      <div style={center(28)}><Icon d="M6 3l5 5-5 5" color="#5C5C61" join="round" /></div>
      <div style={{ position: 'absolute', left: 16, top: 14, display: 'flex', gap: 8 }}>
        {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => <div key={c} style={{ width: 12, height: 12, borderRadius: 6, background: c }} />)}
      </div>
    </div>
    <div style={{ display: 'flex', alignItems: 'center', height: 40, flexGrow: 1, gap: 2 }}>
      <Tab t={t} d="M2 9.5h3.5l1 2h3l1-2H14M2 9.5L4 3h8l2 6.5V13H2V9.5Z" label="Inbox" />
      <Tab t={t} d={BELL} label="Notifications" />
      <Tab t={t} d={HASH} label="general" />
      <Tab t={t} d={HASH} label="design" active />
      <div style={center(28)}><Icon d="M8 3v10M3 8h10" size={14} color={t.icon} /></div>
    </div>
    <div style={center(28, { marginRight: 8 })}>
      <svg width="16" height="16" viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="10" rx="2" fill="none" stroke={t.icon} strokeWidth="1.4" /><path d="M10 3v10" fill="none" stroke={t.icon} strokeWidth="1.4" /></svg>
    </div>
  </div>
)

const Rail = ({ t }) => (
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 48, flexShrink: 0, paddingTop: 6, paddingBottom: 12, boxSizing: 'border-box' }}>
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <div style={center(32, { marginBottom: 6 })}>
        <div style={center(22, { borderRadius: 6, background: t.logoBg })}>
          <div style={{ width: 10, height: 10, borderRadius: 5, boxShadow: `${t.logoRing} 0px 0px 0px 2.5px inset` }} />
        </div>
      </div>
      <div style={center(32, { borderRadius: 8, background: t.railActive })}><Icon d="M2.5 7L8 2.5L13.5 7V13.5H9.5V10H6.5V13.5H2.5V7Z" color={t.strong} join="round" /></div>
      <div style={center(32, { position: 'relative' })}>
        <Icon d={BELL} color={t.icon} join="round" />
        <div style={{ position: 'absolute', top: -2, right: -3, minWidth: 16, height: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px', boxSizing: 'border-box', borderRadius: 8, background: t.badgeBg, boxShadow: `${t.badgeRing} 0px 0px 0px 2px` }}>
          <div style={text(11, 12, t.badgeFg, 600)}>2</div>
        </div>
      </div>
      <div style={center(32, { position: 'relative' })}>
        <svg width="16" height="16" viewBox="0 0 16 16"><rect x="2" y="3.5" width="12" height="9" rx="1.5" fill="none" stroke={t.icon} strokeWidth="1.4" /><path d="M2.5 4.5L8 8.5l5.5-4" fill="none" stroke={t.icon} strokeWidth="1.4" /></svg>
        <svg width="6" height="6" viewBox="0 0 6 6" style={{ position: 'absolute', top: 5, right: 5 }}><circle cx="3" cy="3" r="3" fill="#A8A8AD" /></svg>
      </div>
      <div style={center(32)}><svg width="16" height="16" viewBox="0 0 16 16"><rect x="2.5" y="3.5" width="11" height="10" rx="1.5" fill="none" stroke={t.icon} strokeWidth="1.4" /><path d="M2.5 6.5h11M5.5 2v2.5M10.5 2v2.5" fill="none" stroke={t.icon} strokeWidth="1.4" strokeLinecap="round" /></svg></div>
      <div style={center(32)}><Icon d="M4 2h5.5L12.5 5v9h-8.5V2Z M9 2v3.5h3.5" color={t.icon} join="round" /></div>
      <div style={center(32)}><svg width="16" height="16" viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="10" rx="2" fill="none" stroke={t.icon} strokeWidth="1.4" /><path d="M5 6.5l2 1.5-2 1.5M8.5 10h2.5" fill="none" stroke={t.icon} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
    </div>
    <div style={{ flexGrow: 1 }} />
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
      <div style={center(32)}><Icon d="M13 9.5A5.5 5.5 0 1 1 6.5 3a4.5 4.5 0 0 0 6.5 6.5Z" color={t.icon} join="round" /></div>
      <div style={center(28, { borderRadius: 8, background: '#31635A', position: 'relative' })}>
        <div style={text(13, 16, '#FFFFFFEB', 600)}>C</div>
        <svg width="12" height="12" viewBox="0 0 12 12" style={{ position: 'absolute', right: -3, bottom: -3 }}><circle cx="6" cy="6" r="5" fill="#4ADE80" stroke="#000000" strokeWidth="2" /></svg>
      </div>
    </div>
  </div>
)

const Row = ({ t, active, children }) => (
  <div style={{ height: 28, display: 'flex', alignItems: 'center', padding: '0 8px', borderRadius: 6, gap: 8, flexShrink: 0, background: active ? t.activeBg : 'transparent' }}>{children}</div>
)
const Square = ({ bg, letter, size = 14, radius = 4, color = '#FFFFFFEB', weight = 700, ring }) => (
  <div style={center(16)}>
    <div style={center(size, { borderRadius: radius, background: bg, boxShadow: ring })}>
      <div style={text(9, 10, color, weight)}>{letter}</div>
    </div>
  </div>
)
const Section = ({ t, label }) => (
  <div style={{ height: 28, display: 'flex', alignItems: 'center', marginTop: 12, padding: '0 8px', flexShrink: 0 }}>
    <div style={text(12, 16, t.faint, 500)}>{label}</div>
  </div>
)
const Count = ({ t, n }) => <div style={text(12, 16, t.faint, 500)}>{n}</div>

const Sidebar = ({ t }) => {
  const channels = [
    { name: 'design', active: true },
    { name: 'billing-approvals' },
    { name: 'customers', unread: true },
    { name: 'eng' },
    { name: 'ext-linear', square: { bg: '#2E3238', letter: 'L', color: '#ECECEE', ring: '#FFFFFF24 0px 0px 0px 0.5px inset' } },
    { name: 'ext-northwind', unread: true, count: 1, square: { bg: '#42754E', letter: 'N' } },
    { name: 'ext-stripe', square: { bg: '#5B4FD6', letter: 'S', color: '#FFFFFF' } },
    { name: 'ext-vercel', vercel: true },
    { name: 'general' },
    { name: 'leadership', lock: true },
  ]
  const dms = [
    { bg: '#31635A', l: 'C', name: 'Charlie Lamb', you: true },
    { bg: '#7A3A36', l: 'D', name: 'Daniel Ortiz', when: 'Sun' },
    { bg: '#8A5366', l: 'M', name: 'Maya Chen', when: 'Sun' },
    { bg: '#35518C', l: '3', name: 'Maya, Daniel, Priya', when: 'Mon' },
    { bg: '#966E2B', l: 'P', name: 'Priya Raman', when: 'Sun' },
    { bg: '#42754E', l: 'S', name: 'Sarah Kim', when: '14 Nov' },
  ]
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: 252, flexShrink: 0, padding: '0 8px', boxSizing: 'border-box', overflow: 'clip' }}>
      <div style={{ display: 'flex', alignItems: 'center', height: 44, flexShrink: 0, paddingLeft: 8, gap: 4 }}>
        <div style={text(13, 18, t.strong, 600, { letterSpacing: '-0.006em' })}>Autumn</div>
        <Icon d="M4 6l4 4 4-4" size={12} color={t.icon} width={1.6} join="round" />
        <div style={{ flexGrow: 1 }} />
        <div style={center(28)}><svg width="16" height="16" viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.5" fill="none" stroke={t.icon} strokeWidth="1.4" /><path d="M10.5 10.5L14 14" fill="none" stroke={t.icon} strokeWidth="1.4" strokeLinecap="round" /></svg></div>
        <div style={center(28)}><Icon d="M13.5 8.5v4a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h4 M11.5 2l2.5 2.5-6 6H5.5V8l6-6Z" color={t.icon} join="round" /></div>
      </div>
      <Row t={t}><Icon d="M14 2L7 9M14 2l-4.5 12-2.5-5-5-2.5L14 2Z" color={t.icon} join="round" /><div style={navText(t)}>Drafts &amp; sent</div><Count t={t} n="2" /></Row>
      <Row t={t}><Icon d="M4 2.5h8v11l-4-3-4 3v-11Z" color={t.icon} join="round" /><div style={navText(t)}>Later</div></Row>
      <Row t={t}><Icon d={BUBBLE} color={t.icon} join="round" /><div style={navText(t)}>Threads</div><Count t={t} n="3" /></Row>
      <Section t={t} label="Channels" />
      {channels.map((c) => (
        <Row key={c.name} t={t} active={c.active}>
          {c.square ? <Square {...c.square} /> : c.vercel ? (
            <svg width="16" height="16" viewBox="0 0 16 16"><path d="M8 3.5l5 9H3l5-9Z" fill="#A8A8AD" /></svg>
          ) : c.lock ? (
            <svg width="16" height="16" viewBox="0 0 16 16"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5" fill="none" stroke={t.icon} strokeWidth="1.3" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke={t.icon} strokeWidth="1.3" /></svg>
          ) : <Icon d={HASH} color={c.active || c.unread ? (t === dark ? t.strong : t.muted) : t.icon} width={1.3} />}
          <div style={navText(t, c.active || c.unread, c.unread)}>{c.name}</div>
          {c.count && <div style={text(12, 16, t.unreadCount, 500, { minWidth: 18, textAlign: 'right' })}>{c.count}</div>}
        </Row>
      ))}
      <Section t={t} label="Direct messages" />
      <Row t={t}>
        <div style={center(16, { borderRadius: 4, background: '#966E2B', position: 'relative' })}>
          <div style={text(9, 10, '#FFFFFFEB', 600)}>A</div>
          <svg width="8" height="8" viewBox="0 0 8 8" style={{ position: 'absolute', right: -3, bottom: -3 }}><circle cx="4" cy="4" r="3" fill="#4ADE80" stroke="#000000" strokeWidth="1.5" /></svg>
        </div>
        <div style={navText(t, true, true)}>Ana Ruiz</div>
        <div style={{ minWidth: 18, height: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px', boxSizing: 'border-box', borderRadius: 8, background: t.badgeBg }}>
          <div style={text(11, 12, t.badgeFg, 600)}>2</div>
        </div>
      </Row>
      {dms.map((d) => (
        <Row key={d.name} t={t}>
          <div style={center(16, { borderRadius: 4, background: d.bg })}><div style={text(9, 10, '#FFFFFFEB', 600)}>{d.l}</div></div>
          {d.you ? (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexGrow: 1 }}>
              <div style={text(13, 18, t.muted, 500, { letterSpacing: '-0.006em' })}>{d.name}</div>
              <div style={text(12, 16, t.faint)}>you</div>
            </div>
          ) : <div style={navText(t)}>{d.name}</div>}
          {d.when && <div style={text(12, 16, t.faint)}>{d.when}</div>}
        </Row>
      ))}
    </div>
  )
}

const Avatar = ({ bg, l, size = 32, radius = 8, fs = 13, ring, ml }) => (
  <div style={center(size, { borderRadius: radius, background: bg, boxShadow: ring, marginLeft: ml })}>
    <div style={text(fs, fs === 13 ? 16 : 12, '#FFFFFFEB', 600)}>{l}</div>
  </div>
)
const Day = ({ t, label }) => (
  <div style={{ display: 'flex', alignItems: 'center', height: 32, flexShrink: 0, padding: '12px 24px 4px', gap: 10, boxSizing: 'border-box' }}>
    <div style={text(12, 16, t.faint, 500)}>{label}</div>
    <div style={{ flexGrow: 1, height: 1, background: t.rule }} />
  </div>
)
const Msg = ({ t, bg, l, name, time, children }) => (
  <div style={{ display: 'flex', padding: '6px 24px', gap: 8 }}>
    <div style={{ marginTop: 1 }}><Avatar bg={bg} l={l} /></div>
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flexGrow: 1, gap: 2 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <div style={text(14, 20, t.strong, 600)}>{name}</div>
        <div style={text(12, 16, t.time)}>{time}</div>
      </div>
      {children}
    </div>
  </div>
)
const Body = ({ t, children }) => <div style={text(14, 20, t.body)}>{children}</div>
const Mention = ({ t, children }) => <span style={{ color: t.mention, fontWeight: 500 }}>{children}</span>
const Code = ({ t, color, children }) => <div style={{ whiteSpace: 'pre', fontFamily: mono, fontSize: 12, lineHeight: '20px', color }}>{children}</div>
const P = ({ c, children }) => <span style={{ color: c }}>{children}</span>

const Pane = ({ t }) => (
  <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, marginRight: 8, marginBottom: 8, borderRadius: 10, overflow: 'clip', flexGrow: 1, flexBasis: 0, boxShadow: t.paneShadow, background: t.pane }}>
    <div style={{ display: 'flex', alignItems: 'center', height: 44, flexShrink: 0, padding: '0 12px 0 16px', gap: 8 }}>
      <div style={center(24, { marginRight: 2 })}>
        <svg width="12" height="12" viewBox="0 0 16 16">
          {[[5, 1, 2.6, 6.4], [8.6, 5, 6.4, 2.6], [8.4, 8.6, 2.6, 6.4], [1, 8.4, 6.4, 2.6], [1, 5, 2.6, 2.6], [8.6, 1, 2.6, 2.6], [12.4, 8.4, 2.6, 2.6], [4.8, 12.4, 2.6, 2.6]].map(([x, y, w, h]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="1.3" fill={t.grip} />
          ))}
        </svg>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', minWidth: 0, flexGrow: 1, gap: 6 }}>
        <Icon d={HASH} color={t.muted} />
        <div style={text(15, 20, t.strong, 600, { letterSpacing: '-0.014em' })}>design</div>
        <div style={text(13, 20, t.time, 400, { marginLeft: 6, whiteSpace: 'pre' })}>Product, design reviews and the Northwind pilot</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', height: 24, padding: '0 6px 0 2px', gap: 6 }}>
        <div style={{ display: 'flex' }}>
          <Avatar bg="#8A5366" l="M" size={20} radius={6} fs={10} ring={`${t.avatarRing} 0px 0px 0px 2px`} />
          <Avatar bg="#7A3A36" l="D" size={20} radius={6} fs={10} ring={`${t.avatarRing} 0px 0px 0px 2px`} ml={-4} />
          <Avatar bg="#966E2B" l="P" size={20} radius={6} fs={10} ring={`${t.avatarRing} 0px 0px 0px 2px`} ml={-4} />
        </div>
        <div style={text(13, 16, t.muted, 500)}>12</div>
      </div>
      <div style={center(24)}><Icon d={BELL} color="#8A8A8F" join="round" /></div>
      <div style={center(24)}><svg width="16" height="16" viewBox="0 0 16 16">{[3.5, 8, 12.5].map((cx) => <circle key={cx} cx={cx} cy="8" r="1.2" fill="#8A8A8F" />)}</svg></div>
    </div>
    <div style={{ display: 'flex', alignItems: 'center', height: 36, flexShrink: 0, padding: '0 12px 0 16px', gap: 16, boxShadow: `${t.hairline} 0px -0.5px 0px inset` }}>
      <div style={{ display: 'flex', alignItems: 'center', height: 36, gap: 6, boxShadow: `${t.strong} 0px -2px 0px inset` }}>
        <Icon d={BUBBLE} size={14} color={t.strong} join="round" />
        <div style={text(13, 16, t.strong, 500)}>Messages</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', height: 36, gap: 6 }}>
        <Icon d="M10.5 4.5l-5 5a1.5 1.5 0 0 0 2 2l5.5-5.5a3 3 0 0 0-4-4L3.5 7.5a4.5 4.5 0 0 0 6 6L14 9" size={14} color={t.muted} />
        <div style={text(13, 16, t.muted, 500)}>Files</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', height: 36, gap: 6 }}>
        <Icon d="M9.5 2l4.5 4.5-2.5 1-2.5 2.5-.5 3L2 6.5l3-.5L7.5 3.5l1-2.5Z M5 11l-3 3" size={14} color={t.muted} join="round" />
        <div style={text(13, 16, t.muted, 500)}>Pins</div>
        <div style={text(13, 16, t.faint, 500)}>3</div>
      </div>
    </div>
    <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, flexBasis: 0, minHeight: 0 }}>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', flexGrow: 1, flexBasis: 0, minHeight: 0, paddingBottom: 4, overflow: 'clip' }}>
        <Day t={t} label="Yesterday" />
        <Msg t={t} bg="#42754E" l="S" name="Sarah Kim" time="4:18 PM"><Body t={t}>Northwind asked for the reading pane on the right by default. Parking it until the composer lands.</Body></Msg>
        <Msg t={t} bg="#31635A" l="C" name="Charlie Lamb" time="4:31 PM"><Body t={t}>Agreed. Composer first, then the pane. I want it feeling premium before the pilot.</Body></Msg>
        <Day t={t} label="Today" />
        <Msg t={t} bg="#8A5366" l="M" name="Maya Chen" time="10:42 AM">
          <Body t={t}>Composer round 2 is up. Same outline as C2, but it sits flush with the column now, no float.</Body>
          <div style={{ display: 'flex', alignItems: 'center', height: 22, marginTop: 4, gap: 8 }}>
            <div style={{ display: 'flex' }}>
              <Avatar bg="#966E2B" l="P" size={20} radius={6} fs={10} ring={`${t.avatarRing} 0px 0px 0px 2px`} />
              <Avatar bg="#7A3A36" l="D" size={20} radius={6} fs={10} ring={`${t.avatarRing} 0px 0px 0px 2px`} ml={-4} />
              <Avatar bg="#31635A" l="C" size={20} radius={6} fs={10} ring={`${t.avatarRing} 0px 0px 0px 2px`} ml={-4} />
            </div>
            <div style={text(13, 16, t.replies, 600)}>4 replies</div>
            <div style={text(12, 16, t.faint)}>Last reply today at 11:05 AM</div>
          </div>
        </Msg>
        <Msg t={t} bg="#7A3A36" l="D" name="Daniel Ortiz" time="10:51 AM">
          <Body t={t}>Card ring for reference, it's all one shadow stack:</Body>
          <div style={{ marginTop: 4, maxWidth: 560, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', padding: '10px 12px', borderRadius: 8, boxShadow: `${t.codeRing} 0px 0px 0px 1px inset`, background: t.codeBg }}>
            <Code color={t.codeSel}>.composer-card <P c={t.body}>{'{'}</P></Code>
            <Code color={t.codeProp}>{'  '}border-radius<P c={t.body}>: </P><P c={t.codeNum}>12px</P><P c={t.body}>;</P></Code>
            <Code color={t.codeProp}>{'  '}box-shadow<P c={t.body}>: inset 0 0 0 </P><P c={t.codeNum}>{t.ringPx}</P><P c={t.body}> </P><P c={t.codeVar}>var(--ring-line)</P><P c={t.body}>;</P></Code>
            <Code color={t.body}>{'}'}</Code>
          </div>
        </Msg>
        <div style={{ display: 'flex', padding: '4px 24px 6px', gap: 8 }}>
          <div style={{ width: 32, flexShrink: 0 }} />
          <Body t={t}>Focus only {t.focusVerb} the ring and adds the 3px halo. Nothing else moves.</Body>
        </div>
        <Msg t={t} bg="#966E2B" l="P" name="Priya Raman" time="11:02 AM">
          <Body t={t}><Mention t={t}>@Maya Chen</Mention> looks right to me. Review notes attached.</Body>
          <div style={{ display: 'flex', marginTop: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', height: 24, padding: '0 8px 0 6px', borderRadius: 6, gap: 6, boxShadow: `${t.fileRing} 0px 0px 0px 1px inset`, background: t.fileBg }}>
              <Icon d={PDF} size={13} color={t.fileIcon} width={1.8} join="round" />
              <div style={text(12, 16, t.fileName, 500)}>review-notes.pdf</div>
              <div style={text(12, 16, t.faint)}>1.2 MB</div>
            </div>
          </div>
        </Msg>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', flexShrink: 0, padding: '8px 24px 0' }}>
        <div style={{ display: 'flex', flexDirection: 'column', padding: '12px 8px 8px', borderRadius: 12, gap: 6, boxShadow: t.cardShadow, background: t.card }}>
          <div style={{ padding: '0 8px' }}>
            <Body t={t}>Thanks all. Merging the outline today, <Mention t={t}>@Priya Raman</Mention> can you check light mode?</Body>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', height: 28, flexShrink: 0, paddingLeft: 2, gap: 2 }}>
            <div style={center(24, { borderRadius: 999, background: t.plusBg })}>
              <svg width="16" height="16" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke={t.tool} strokeWidth="1.75" strokeLinecap="round" /></svg>
            </div>
            <div style={center(24)}>
              <svg width="16" height="16" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke={t.tool} strokeWidth="1.75" /><path d="M8 14s1.5 2 4 2 4-2 4-2" fill="none" stroke={t.tool} strokeWidth="1.75" strokeLinecap="round" /><path d="M9 9h.01M15 9h.01" fill="none" stroke={t.tool} strokeWidth="2.4" strokeLinecap="round" /></svg>
            </div>
            <div style={center(24)}>
              <svg width="16" height="16" viewBox="0 0 24 24"><path d="M5 12h.01M12 12h.01M19 12h.01" fill="none" stroke={t.tool} strokeWidth="2.4" strokeLinecap="round" /></svg>
            </div>
            <div style={{ flexGrow: 1 }} />
            <div style={{ display: 'flex', alignItems: 'center', height: 24, padding: '0 8px', borderRadius: 6, gap: 6, background: '#1200FF' }}>
              <div style={text(12, 16, '#FFFFFF', 500)}>Send</div>
              <div style={text(10, 16, '#FFFFFFA6', 500)}>⌘↵</div>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', height: 24, padding: '0 8px', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', width: 20, gap: 3 }}>
            {t.dots.map((c, i) => <div key={i} style={{ width: 4, height: 4, borderRadius: 2, background: c }} />)}
          </div>
          <div style={text(12, 16, t.time)}>Maya Chen is typing…</div>
        </div>
        <div style={{ height: 12 }} />
      </div>
    </div>
  </div>
)

const Channel = ({ t }) => (
  <div style={{ display: 'flex', flexDirection: 'column', width: 1440, height: 900, overflow: 'clip', background: t.shell, WebkitFontSmoothing: 'antialiased', fontSize: 12, lineHeight: '16px', boxSizing: 'border-box' }}>
    <TitleBar t={t} />
    <div style={{ display: 'flex', minHeight: 0, flexGrow: 1, flexBasis: 0 }}>
      <Rail t={t} />
      <Sidebar t={t} />
      <Pane t={t} />
    </div>
  </div>
)

export const Dark = () => <Channel t={dark} />
export const Light = () => <Channel t={light} />
