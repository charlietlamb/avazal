export default function Board() {
  return (
    <div className="[font-synthesis:none] wrap-anywhere flex overflow-clip w-360 h-225 pr-2 relative py-2 bg-background antialiased text-xs/4">
      <div className="flex flex-col shrink-0 w-58 py-1 px-3">
        <div className="flex items-center h-10 shrink-0 px-2 gap-2">
          <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
            <path d="M10 3.5 5.5 8l4.5 4.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="tracking-[-0.01em] font-['Inter',system-ui,sans-serif] font-[600] text-ink text-sm/5">
            Settings
          </div>
        </div>
        <div className="flex items-center h-7 mt-2.5 shrink-0 px-2">
          <div className="font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
            Account
          </div>
        </div>
        <div className="flex flex-col gap-px">
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <circle cx="8" cy="5.6" r="2.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <path d="M3 13.6c.7-2.4 2.6-3.7 5-3.7s4.3 1.3 5 3.7" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Profile
            </div>
          </div>
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <path d="M4.2 10.8V7.2a3.8 3.8 0 0 1 7.6 0v3.6l1.2 1.6H3l1.2-1.6ZM6.6 14.2h2.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Notifications
            </div>
          </div>
        </div>
        <div className="flex items-center h-7 mt-5 shrink-0 px-2">
          <div className="font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
            Workspace
          </div>
        </div>
        <div className="flex flex-col gap-px">
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <path d="M2.5 5h6M12.5 5h1M2.5 11h1M7.5 11h6" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
              <circle cx="10.5" cy="5" r="1.7" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <circle cx="5.5" cy="11" r="1.7" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              General
            </div>
          </div>
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <circle cx="6" cy="5.5" r="2.3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <path d="M1.8 13c.6-2.2 2.2-3.3 4.2-3.3s3.6 1.1 4.2 3.3M10.6 3.4a2.3 2.3 0 0 1 0 4.3M12 9.9c1.2.5 1.9 1.5 2.2 3.1" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Members
            </div>
          </div>
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <rect x="2" y="3.2" width="12" height="9.6" rx="2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <circle cx="6" cy="7.2" r="1.4" fill="none" stroke="var(--color-icon)" strokeWidth="1.3" />
              <path d="M4 10.6c.4-.8 1.1-1.2 2-1.2s1.6.4 2 1.2M9.8 6.8h2.4M9.8 9.4h1.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              People
            </div>
          </div>
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5 [background-color:var(--color-selected)]">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <circle cx="5.4" cy="10.6" r="2.6" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" />
              <path d="M7.3 8.7 13 3M11.2 4.8l1.6 1.6M9.6 6.4l1.3 1.3" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
              API keys
            </div>
          </div>
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <ellipse cx="8" cy="4" rx="5" ry="1.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <path d="M3 4v8c0 1 2.2 1.8 5 1.8s5-.8 5-1.8V4M3 8c0 1 2.2 1.8 5 1.8s5-.8 5-1.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Data
            </div>
          </div>
        </div>
        <div className="grow basis-[0%]" />
        <div className="flex items-center h-10 mt-0.5 shrink-0 px-2 gap-2.5">
          <div className="flex items-center justify-center shrink-0 rounded-sm bg-avatar-teal size-5">
            <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
              C
            </div>
          </div>
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
            Charlie Lamb
          </div>
        </div>
      </div>
      <div className="min-w-0 flex flex-col grow basis-[0%] rounded-panel overflow-clip [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-panel">
        <div className="flex items-center h-13 shrink-0 pr-4 pl-6 gap-2 [box-shadow:var(--color-border-subtle)_0px_-0.5px_0px_inset]">
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
            API keys
          </div>
        </div>
        <div className="flex justify-center min-h-0 grow basis-[0%] pt-10">
          <div className="flex flex-col w-160 shrink-0 gap-8">
            <div className="flex items-center h-7 shrink-0 gap-2">
              <div className="flex items-center w-65 h-7 shrink-0 px-2.5 rounded-[7px] gap-2 [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-alpha-4">
                <svg width="13" height="13" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <circle cx="7" cy="7" r="4.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
                  <path d="m10.5 10.5 3 3" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Search keys
                </div>
              </div>
              <div className="grow basis-[0%]" />
              <div className="flex items-center h-7 px-2.5 rounded-[7px] gap-1.5 bg-brand">
                <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M8 3.5v9M3.5 8h9" fill="none" stroke="var(--color-primary-foreground)" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-primary-foreground text-label/4.5">
                  Create key
                </div>
              </div>
            </div>
            <div className="flex flex-col">
              <div className="flex items-center h-8 shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                  Keys
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center shrink-0 rounded-sm [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset] size-5">
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="5.4" cy="10.6" r="2.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
                    <path d="M7.3 8.7 13 3M11.2 4.8l1.6 1.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Claude Code
                </div>
                <div className="w-30 shrink-0 font-['Inter',system-ui,sans-serif] text-ink-secondary text-label/4.5">
                  Read only
                </div>
                <div className="w-22 shrink-0 text-right font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  2h ago
                </div>
                <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
                  <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="3.5" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="8" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="12.5" cy="8" r="1.1" fill="var(--color-icon)" />
                  </svg>
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center shrink-0 rounded-sm [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset] size-5">
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="5.4" cy="10.6" r="2.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
                    <path d="M7.3 8.7 13 3M11.2 4.8l1.6 1.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Flight Control
                </div>
                <div className="w-30 shrink-0 font-['Inter',system-ui,sans-serif] text-ink-secondary text-label/4.5">
                  Events write
                </div>
                <div className="w-22 shrink-0 text-right font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  5m ago
                </div>
                <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
                  <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="3.5" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="8" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="12.5" cy="8" r="1.1" fill="var(--color-icon)" />
                  </svg>
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center shrink-0 rounded-sm [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset] size-5">
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="5.4" cy="10.6" r="2.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
                    <path d="M7.3 8.7 13 3M11.2 4.8l1.6 1.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Eval runner
                </div>
                <div className="w-30 shrink-0 font-['Inter',system-ui,sans-serif] text-ink-secondary text-label/4.5">
                  Read only
                </div>
                <div className="w-22 shrink-0 text-right font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  Never used
                </div>
                <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
                  <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="3.5" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="8" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="12.5" cy="8" r="1.1" fill="var(--color-icon)" />
                  </svg>
                </div>
              </div>
            </div>
            <div className="flex flex-col">
              <div className="flex items-center h-8 shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                  Connected apps
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center w-5 shrink-0">
                  <svg width="15" height="15" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="m4.714 15.956 4.717-2.647.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.696-.0729-2.337-.0971-2.265-.1214-.5707-.1215-.5343-.7042.055-.3522.48-.3218.686.061 1.518.1032 2.277.1578 1.651.0972 2.447.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.836l-2.55-1.688-1.336-.9714-.7225-.4918-.3643-.4614-.1578-1.008.6557-.7225.88.607.225.607.893.686 1.906 1.475 2.489 1.834.3643.303.1457-.1032.018-.0728-.164-.2733-1.354-2.447-1.445-2.489-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.134 6.7 0l.9957.134.419.364.6192 1.415 1.002 2.228 1.554 3.03.4553.899.2429.832.091.255h.1579v-.1457l.1275-1.706.237-2.095.2307-2.696.0789-.7589.376-.9107.747-.4918.583.2793.48.686-.668.443-.2853 1.852-.5586 2.902-.3643 1.943h.2125l.2429-.2429.983-1.305 1.651-2.064.7286-.8196.85-.9046.546-.4311h1.032l.759 1.129-.34 1.166-1.063 1.348-.8804 1.141-1.263 1.7-.7893 1.36.073.1093.188-.0183 2.853-.607 1.542-.2794 1.84-.3157.832.3886.91.395-.3278.807-1.967.486-2.307.4614-3.436.8136-.425.03.486.061 1.548.1457.662.0364h1.621l3.018.2247.789.522.474.6376-.79.486-1.214.6193-1.639-.3886-3.825-.9107-1.311-.3279h-.1822v.1093l1.093 1.069 2.003 1.809 2.507 2.331.1275.577-.3218.455-.34-.0486-2.204-1.657-.85-.7468-1.925-1.621h-.1275v.17l.4432.65 2.344 3.521.1214 1.081-.17.352-.6071.212-.6679-.1214-1.372-1.925L14.38 17.959l-1.141-1.943-.1397.079-.674 7.255-.3156.37-.7286.279-.6071-.4614-.3218-.7468.322-1.475.3886-1.925.3157-1.53.285-1.9.17-.6314-.0121-.0425-.1397.018-1.433 1.967-2.18 2.945-1.724 1.846-.4128.164-.7164-.3704.067-.6618.401-.5889 2.386-3.036 1.439-1.882.929-1.087-.0062-.1579h-.0546l-6.338 4.116-1.129.1457-.4857-.4554.061-.7467.231-.2429 1.906-1.311Z" fill="#D97757" />
                  </svg>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Claude
                </div>
                <div className="w-30 shrink-0 font-['Inter',system-ui,sans-serif] text-ink-secondary text-label/4.5">
                  Read only
                </div>
                <div className="w-22 shrink-0 text-right font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  1d ago
                </div>
                <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
                  <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="3.5" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="8" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="12.5" cy="8" r="1.1" fill="var(--color-icon)" />
                  </svg>
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center w-5 shrink-0">
                  <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23" fill="var(--color-ink)" />
                  </svg>
                </div>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Cursor
                </div>
                <div className="w-30 shrink-0 font-['Inter',system-ui,sans-serif] text-ink-secondary text-label/4.5">
                  Read only
                </div>
                <div className="w-22 shrink-0 text-right font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  3d ago
                </div>
                <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
                  <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="3.5" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="8" cy="8" r="1.1" fill="var(--color-icon)" />
                    <circle cx="12.5" cy="8" r="1.1" fill="var(--color-icon)" />
                  </svg>
                </div>
              </div>
            </div>
            <div className="flex flex-col">
              <div className="flex items-center h-8 shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                  Endpoints
                </div>
              </div>
              <div className="flex items-center h-12 shrink-0 gap-3">
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  MCP server
                </div>
                <div className="flex items-center w-75 h-8 shrink-0 pr-1 pl-3 rounded-md gap-2 [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-alpha-4">
                  <div className="grow basis-[0%] font-['Geist_Mono',system-ui,sans-serif] text-ink-body text-xs/4">
                    https://api.avazal.com/mcp
                  </div>
                  <div className="flex items-center justify-center shrink-0 rounded-sm size-6">
                    <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                      <rect x="5.5" y="5.5" width="8" height="8" rx="1.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
                      <path d="M10.5 3.6V3.8A1.3 1.3 0 0 0 9.2 2.5H3.8A1.3 1.3 0 0 0 2.5 3.8v5.4a1.3 1.3 0 0 0 1.3 1.3h.2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
                    </svg>
                  </div>
                </div>
              </div>
              <div className="flex items-center h-12 shrink-0 gap-3">
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  API
                </div>
                <div className="flex items-center w-75 h-8 shrink-0 pr-1 pl-3 rounded-md gap-2 [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-alpha-4">
                  <div className="grow basis-[0%] font-['Geist_Mono',system-ui,sans-serif] text-ink-body text-xs/4">
                    https://api.avazal.com/v1
                  </div>
                  <div className="flex items-center justify-center shrink-0 rounded-sm size-6">
                    <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                      <rect x="5.5" y="5.5" width="8" height="8" rx="1.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
                      <path d="M10.5 3.6V3.8A1.3 1.3 0 0 0 9.2 2.5H3.8A1.3 1.3 0 0 0 2.5 3.8v5.4a1.3 1.3 0 0 0 1.3 1.3h.2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="absolute left-0 top-0 w-360 h-225 flex items-center justify-center bg-[#0000008C]">
        <div className="flex flex-col w-120 shrink-0 p-5 rounded-[14px] gap-4 [box-shadow:var(--color-edge)_0px_0px_0px_0.5px_inset,#00000080_0px_24px_64px] [background-color:var(--color-menu)]">
          <div className="flex items-center h-7 shrink-0">
            <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[600] text-ink text-title/5">
              Create key
            </div>
            <div className="flex items-center justify-center shrink-0 rounded-[7px] size-7">
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="m4 4 8 8M12 4l-8 8" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center h-8 gap-3 shrink-0">
              <div className="w-22 shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Name
              </div>
              <div className="flex items-center h-8 grow basis-[0%] px-3 rounded-md [box-shadow:var(--color-ink)_0px_0px_0px_1px,#FFFFFF14_0px_0px_0px_3px] [background-color:var(--color-raised)]">
                <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                  Claude Code
                </div>
                <div className="w-px h-4 ml-px shrink-0 bg-ink" />
              </div>
            </div>
            <div className="flex items-center h-8 gap-3 shrink-0">
              <div className="w-22 shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Expires
              </div>
              <div className="flex items-center h-8 grow basis-[0%] pr-2.5 pl-3 rounded-md gap-1.5 [box-shadow:#FFFFFF24_0px_0px_0px_0.5px,#00000066_0px_1px_2px] [background-color:var(--color-raised)]">
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                  90 days
                </div>
                <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center h-6 shrink-0">
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Access
              </div>
            </div>
            <div className="flex flex-col rounded-lg [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset]">
              <div className="flex items-center h-11 px-3 gap-2.5 shrink-0 [box-shadow:var(--color-border-subtle)_0px_-0.5px_0px_inset]">
                <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M1.8 8h2.6l1.9-4.6 3.4 9.2 1.9-4.6h2.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Events
                </div>
                <div className="flex p-0.5 rounded-[7px] bg-alpha-4">
                  <div className="flex items-center justify-center w-13 h-6 rounded-[5px] shrink-0">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                      None
                    </div>
                  </div>
                  <div className="flex items-center justify-center w-13 h-6 rounded-[5px] shrink-0 [box-shadow:#FFFFFF1A_0px_0px_0px_0.5px,#00000066_0px_1px_2px] [background-color:var(--color-raised)]">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-xs/4">
                      Read
                    </div>
                  </div>
                  <div className="flex items-center justify-center w-13 h-6 rounded-[5px] shrink-0">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                      Write
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center h-11 px-3 gap-2.5 shrink-0 [box-shadow:var(--color-border-subtle)_0px_-0.5px_0px_inset]">
                <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <circle cx="6" cy="5.5" r="2.3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
                  <path d="M1.8 13c.6-2.2 2.2-3.3 4.2-3.3s3.6 1.1 4.2 3.3M10.6 3.4a2.3 2.3 0 0 1 0 4.3M12 9.9c1.2.5 1.9 1.5 2.2 3.1" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  People
                </div>
                <div className="flex p-0.5 rounded-[7px] bg-alpha-4">
                  <div className="flex items-center justify-center w-13 h-6 rounded-[5px] shrink-0">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                      None
                    </div>
                  </div>
                  <div className="flex items-center justify-center w-13 h-6 rounded-[5px] shrink-0 [box-shadow:#FFFFFF1A_0px_0px_0px_0.5px,#00000066_0px_1px_2px] [background-color:var(--color-raised)]">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-xs/4">
                      Read
                    </div>
                  </div>
                  <div className="flex items-center justify-center w-13 h-6 rounded-[5px] shrink-0">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                      Write
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center h-11 px-3 gap-2.5 shrink-0 [box-shadow:var(--color-border-subtle)_0px_-0.5px_0px_inset]">
                <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M9.2 1.8 3.4 9h4.2l-.8 5.2L12.6 7H8.4l.8-5.2Z" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinejoin="round" />
                </svg>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Triggers
                </div>
                <div className="flex p-0.5 rounded-[7px] bg-alpha-4">
                  <div className="flex items-center justify-center w-13 h-6 rounded-[5px] shrink-0 [box-shadow:#FFFFFF1A_0px_0px_0px_0.5px,#00000066_0px_1px_2px] [background-color:var(--color-raised)]">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-xs/4">
                      None
                    </div>
                  </div>
                  <div className="flex items-center justify-center w-13 h-6 rounded-[5px] shrink-0">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                      Read
                    </div>
                  </div>
                  <div className="flex items-center justify-center w-13 h-6 rounded-[5px] shrink-0">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                      Write
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center h-11 px-3 gap-2.5 shrink-0">
                <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M2.5 5h6M12.5 5h1M2.5 11h1M7.5 11h6" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
                  <circle cx="10.5" cy="5" r="1.7" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
                  <circle cx="5.5" cy="11" r="1.7" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
                </svg>
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Settings
                </div>
                <div className="flex p-0.5 rounded-[7px] bg-alpha-4">
                  <div className="flex items-center justify-center w-13 h-6 rounded-[5px] shrink-0 [box-shadow:#FFFFFF1A_0px_0px_0px_0.5px,#00000066_0px_1px_2px] [background-color:var(--color-raised)]">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-xs/4">
                      None
                    </div>
                  </div>
                  <div className="flex items-center justify-center w-13 h-6 rounded-[5px] shrink-0">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                      Read
                    </div>
                  </div>
                  <div className="flex items-center justify-center w-13 h-6 rounded-[5px] shrink-0">
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                      Write
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-end pt-1 gap-2">
            <div className="flex items-center h-7 px-2.5 rounded-[7px]">
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-secondary text-label/4.5">
                Cancel
              </div>
            </div>
            <div className="flex items-center h-7 px-2.5 rounded-[7px] bg-brand">
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-primary-foreground text-label/4.5">
                Create key
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
