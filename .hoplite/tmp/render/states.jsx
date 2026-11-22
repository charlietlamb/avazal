const Plus = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
    <path d="M12 5v14M5 12h14" fill="none" stroke="#A8A8AD" strokeWidth="1.75" strokeLinecap="round" />
  </svg>
)
const Smile = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
    <circle cx="12" cy="12" r="9" fill="none" stroke="#A8A8AD" strokeWidth="1.75" />
    <path d="M8 14s1.5 2 4 2 4-2 4-2" fill="none" stroke="#A8A8AD" strokeWidth="1.75" strokeLinecap="round" />
    <path d="M9 9h.01M15 9h.01" fill="none" stroke="#A8A8AD" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
)
const More = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
    <path d="M5 12h.01M12 12h.01M19 12h.01" fill="none" stroke="#A8A8AD" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
)
const font = 'system-ui, sans-serif'
const Toolbar = ({ enabled }) => (
  <div style={{ alignItems: 'center', boxSizing: 'border-box', display: 'flex', flexShrink: 0, gap: '2px', height: '28px', paddingLeft: '2px' }}>
    <div style={{ alignItems: 'center', backgroundColor: '#FFFFFF0F', borderRadius: '999px', boxSizing: 'border-box', display: 'flex', flexShrink: 0, height: '24px', justifyContent: 'center', width: '24px' }}><Plus /></div>
    <div style={{ alignItems: 'center', boxSizing: 'border-box', display: 'flex', flexShrink: 0, height: '24px', justifyContent: 'center', width: '24px' }}><Smile /></div>
    <div style={{ alignItems: 'center', boxSizing: 'border-box', display: 'flex', flexShrink: 0, height: '24px', justifyContent: 'center', width: '24px' }}><More /></div>
    <div style={{ boxSizing: 'border-box', flexGrow: '1' }} />
    <div style={{ alignItems: 'center', backgroundColor: enabled ? '#1200FF' : '#232326', borderRadius: '6px', boxSizing: 'border-box', display: 'flex', gap: '6px', height: '24px', paddingInline: '8px' }}>
      <div style={{ boxSizing: 'border-box', color: enabled ? '#FFFFFF' : '#71717A', fontFamily: font, fontSize: '12px', fontWeight: 500, lineHeight: '16px' }}>Send</div>
      <div style={{ boxSizing: 'border-box', color: enabled ? '#FFFFFFA6' : '#52525B', fontFamily: font, fontSize: '10px', fontWeight: 500, lineHeight: '16px' }}>⌘↵</div>
    </div>
  </div>
)
const Message = ({ color, initial, name, time, text }) => (
  <div style={{ boxSizing: 'border-box', display: 'flex', gap: '8px', paddingBlock: '6px' }}>
    <div style={{ alignItems: 'center', backgroundColor: color, borderRadius: '8px', boxSizing: 'border-box', display: 'flex', flexShrink: '0', height: '32px', justifyContent: 'center', marginTop: '1px', width: '32px' }}>
      <div style={{ boxSizing: 'border-box', color: '#FFFFFFEB', fontFamily: font, fontSize: '13px', fontWeight: 600, lineHeight: '16px' }}>{initial}</div>
    </div>
    <div style={{ boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '0px' }}>
      <div style={{ alignItems: 'baseline', boxSizing: 'border-box', display: 'flex', gap: '8px' }}>
        <div style={{ boxSizing: 'border-box', color: '#ECECEE', fontFamily: font, fontSize: '14px', fontWeight: 600, lineHeight: '20px' }}>{name}</div>
        <div style={{ boxSizing: 'border-box', color: '#6A6A6C', fontFamily: font, fontSize: '12px', lineHeight: '16px' }}>{time}</div>
      </div>
      <div style={{ boxSizing: 'border-box', color: '#D4D4D7', fontFamily: font, fontSize: '14px', lineHeight: '20px' }}>{text}</div>
    </div>
  </div>
)
const ring = '#FFFFFF2E 0px 0px 0px 0.5px inset, #FFFFFF0D 0px 1px 0px inset, #00000099 0px 0px 0px 0.5px'
const card = (shadow) => ({ backgroundColor: '#1C1C1E', borderRadius: '12px', boxShadow: shadow, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '12px', paddingBottom: '8px', paddingInline: '8px', paddingTop: '12px' })
const panel = { backgroundColor: '#141415', borderRadius: '10px', boxShadow: '#FFFFFF14 0px 0px 0px 0.5px inset', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', flexShrink: '0', minWidth: '0px', overflow: 'clip', paddingBottom: '12px', paddingInline: '24px', paddingTop: '16px', width: '708px' }
const Label = ({ children }) => <div style={{ boxSizing: 'border-box', color: '#8A8A8F', fontFamily: font, fontSize: '12px', fontWeight: 500, lineHeight: '16px' }}>{children}</div>
const Line = ({ children }) => <div style={{ boxSizing: 'border-box', color: '#D4D4D7', fontFamily: font, fontSize: '14px', lineHeight: '20px' }}>{children}</div>
const Grow = () => <div style={{ boxSizing: 'border-box', flexGrow: '1' }} />
const Tail = () => <div style={{ boxSizing: 'border-box', flexShrink: 0, height: '24px' }} />
const Row = ({ children }) => <div style={{ boxSizing: 'border-box', display: 'flex', flexBasis: '0%', flexGrow: '1', gap: '8px', minHeight: '0px' }}>{children}</div>
const Priya = ({ text }) => <Message color="#966E2B" initial="P" name="Priya Raman" time="11:02 AM" text={text} />

export default () => (
  <div style={{ backgroundColor: '#000000', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', fontSize: '12px', lineHeight: '16px', overflow: 'clip', overflowWrap: 'anywhere', WebkitFontSmoothing: 'antialiased' }}>
    <div style={{ backgroundColor: '#000000', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', flexShrink: 0, gap: '8px', height: '760px', padding: '8px', width: '1440px' }}>
      <Row>
        <div style={panel}>
          <Label>Empty · #design</Label>
          <Grow />
          <Priya text="Light mode checked, looks right." />
          <div style={card('#FFFFFF1F 0px 0px 0px 0.5px inset, #FFFFFF0D 0px 1px 0px inset, #00000099 0px 0px 0px 0.5px')}>
            <div style={{ boxSizing: 'border-box', paddingInline: '8px' }}>
              <div style={{ boxSizing: 'border-box', color: '#6A6A6C', fontFamily: font, fontSize: '14px', lineHeight: '20px' }}>Message #design</div>
            </div>
            <Toolbar enabled={false} />
          </div>
          <Tail />
        </div>
        <div style={panel}>
          <Label>Typing · multi-line with a mention</Label>
          <Grow />
          <Priya text="Light mode checked, looks right." />
          <div style={card(`${ring}, #FFFFFF0A 0px 0px 0px 3px`)}>
            <div style={{ boxSizing: 'border-box', display: 'flex', flexDirection: 'column', paddingInline: '8px' }}>
              <Line>Plan for Thursday:</Line>
              <Line>1. Ship the outlined composer behind the flag</Line>
              <Line>2. <span style={{ color: '#1D9BD1', fontWeight: 500 }}>@Daniel Ortiz</span> runs the light-mode pass before the pilot</Line>
            </div>
            <Toolbar enabled />
          </div>
          <Tail />
        </div>
      </Row>
      <Row>
        <div style={panel}>
          <Label>File attached</Label>
          <Grow />
          <Priya text="Can someone send the deck?" />
          <div style={card(ring)}>
            <div style={{ boxSizing: 'border-box', paddingInline: '8px' }}>
              <Line>Here you go.</Line>
            </div>
            <div style={{ boxSizing: 'border-box', display: 'flex', gap: '6px', paddingBottom: '2px', paddingInline: '8px', paddingTop: '4px' }}>
              <div style={{ alignItems: 'center', backgroundColor: '#FFFFFF0A', borderRadius: '8px', boxShadow: '#FFFFFF0F 0px 0px 0px 1px inset', boxSizing: 'border-box', display: 'flex', flexShrink: '0', gap: '8px', height: '48px', paddingInline: '8px', width: '176px' }}>
                <div style={{ alignItems: 'center', backgroundColor: '#FFFFFF0F', borderRadius: '6px', boxSizing: 'border-box', display: 'flex', flexShrink: '0', height: '32px', justifyContent: 'center', width: '32px' }}>
                  <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M4 1.8h5.2L12.5 5v9.2H4Z M9 2v3.2h3.3" fill="none" stroke="#F26D6D" strokeWidth="1.5" strokeLinejoin="round" />
                  </svg>
                </div>
                <div style={{ boxSizing: 'border-box', display: 'flex', flexDirection: 'column', minWidth: '0px' }}>
                  <div style={{ boxSizing: 'border-box', color: '#E4E4E6', fontFamily: font, fontSize: '12px', fontWeight: 500, lineHeight: '16px', whiteSpace: 'pre' }}>review-v2.pdf</div>
                  <div style={{ boxSizing: 'border-box', color: '#A8A8AD', fontFamily: font, fontSize: '12px', lineHeight: '16px' }}>PDF · 2.4 MB</div>
                </div>
              </div>
            </div>
            <Toolbar enabled />
          </div>
          <Tail />
        </div>
        <div style={{ ...panel, paddingBottom: 0, paddingInline: 0, paddingTop: 0 }}>
          <div style={{ alignItems: 'center', boxShadow: '#FFFFFF14 0px -0.5px 0px inset', boxSizing: 'border-box', display: 'flex', flexShrink: '0', gap: '6px', height: '44px', paddingLeft: '18px', paddingRight: '10px' }}>
            <div style={{ boxSizing: 'border-box', color: '#ECECEE', fontFamily: font, fontSize: '13px', fontWeight: 600, lineHeight: '20px' }}>Thread</div>
            <div style={{ boxSizing: 'border-box', color: '#6A6A6C', fontFamily: font, fontSize: '13px', lineHeight: '20px' }}>#design</div>
            <Grow />
            <div style={{ alignItems: 'center', boxSizing: 'border-box', display: 'flex', flexShrink: 0, height: '24px', justifyContent: 'center', width: '24px' }}>
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="#8A8A8F" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </div>
          </div>
          <div style={{ boxSizing: 'border-box', display: 'flex', flexDirection: 'column', flexGrow: '1', paddingBottom: '36px', paddingInline: '24px', paddingTop: '12px' }}>
            <Label>Thread reply</Label>
            <Grow />
            <Message color="#8A5366" initial="M" name="Maya Chen" time="10:42 AM" text="Composer round 2 is up. Same outline as C2, but flush." />
            <div style={card(`${ring}, #FFFFFF0A 0px 0px 0px 3px`)}>
              <div style={{ boxSizing: 'border-box', paddingInline: '8px' }}>
                <Line>Approved. Keep the halo subtle.</Line>
              </div>
              <div style={{ alignItems: 'center', boxSizing: 'border-box', display: 'flex', flexShrink: 0, gap: '8px', height: '22px', paddingInline: '8px' }}>
                <div style={{ borderRadius: '4px', boxShadow: '#FFFFFF24 0px 0px 0px 1px inset', boxSizing: 'border-box', flexShrink: '0', height: '14px', width: '14px' }} />
                <div style={{ boxSizing: 'border-box', color: '#A8A8AD', fontFamily: font, fontSize: '12px', lineHeight: '16px' }}>Also send to #design</div>
              </div>
              <Toolbar enabled />
            </div>
          </div>
        </div>
      </Row>
    </div>
  </div>
)
