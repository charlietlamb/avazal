export default function Board() {
  return (
    <div className="[font-synthesis:none] wrap-anywhere flex overflow-clip w-360 h-225 pr-2 py-2 bg-background antialiased text-xs/4">
      <div className="w-58 shrink-0 flex flex-col py-1 px-3">
        <div className="flex items-center h-10 px-2 gap-2.25 shrink-0">
          <div className="flex items-center justify-center shrink-0 rounded-sm bg-ink size-5">
            <div className="rounded-xs shrink-0 [box-shadow:var(--color-background)_0px_0px_0px_2px_inset] size-2" />
          </div>
          <div className="tracking-[-0.01em] font-['Inter',system-ui,sans-serif] font-[600] text-ink text-sm/5">
            Avazal
          </div>
          <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
            <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="grow basis-[0%]" />
          <div className="flex items-center justify-center shrink-0 size-7">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <circle cx="7" cy="7" r="4.25" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <path d="M10.2 10.2 13.5 13.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
        </div>
        <div className="flex flex-col mt-2.5 gap-px">
          <div className="items-center flex shrink-0 h-7.5 px-2 rounded-[7px] gap-2.5 [background-color:var(--color-selected)]">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
              <path d="M2 9.2 3.7 3.6a1 1 0 0 1 1-.7h6.6a1 1 0 0 1 1 .7L14 9.2V12a1.2 1.2 0 0 1-1.2 1.2H3.2A1.2 1.2 0 0 1 2 12V9.2Zm0 0h3.3l.9 1.6h3.6l.9-1.6H14" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
            <div className="grow font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
              Inbox
            </div>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] font-features-['tnum'] text-ink-subtle text-xs/4">
              5
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M1.5 8h3l2-5 3 10 2-5h3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Log
            </div>
          </div>
          <div className="items-center flex shrink-0 h-7.5 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
              <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Chains
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <circle cx="6" cy="5.5" r="2.3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <path d="M1.8 13c.6-2.2 2.2-3.3 4.2-3.3s3.6 1.1 4.2 3.3M10.6 3.4a2.3 2.3 0 0 1 0 4.3M12 9.9c1.2.5 1.9 1.5 2.2 3.1" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              People
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M9 1.8 3.6 9h4.1l-.7 5.2L12.4 7H8.3L9 1.8Z" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Triggers
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M6 1.8v3M10 1.8v3M4 4.8h8v2.6a4 4 0 0 1-8 0V4.8ZM8 11.4v2.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Sources
            </div>
          </div>
        </div>
        <div className="flex items-center h-7 mt-5 px-2 shrink-0">
          <div className="font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
            Views
          </div>
        </div>
        <div className="flex flex-col gap-px">
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M3 4.5h10M5 8h6M7 11.5h2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
              Involving me
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M3 4.5h10M5 8h6M7 11.5h2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
              Deploys
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M3 4.5h10M5 8h6M7 11.5h2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
              Acme
            </div>
          </div>
        </div>
        <div className="grow basis-[0%]" />
        <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
          <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
            <circle cx="8" cy="8" r="2.2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
            <path d="M8 1.8v1.8M8 12.4v1.8M1.8 8h1.8M12.4 8h1.8M3.6 3.6l1.3 1.3M11.1 11.1l1.3 1.3M3.6 12.4l1.3-1.3M11.1 4.9l1.3-1.3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
            Settings
          </div>
        </div>
        <div className="flex items-center h-10 mt-0.5 px-2 gap-2.5 shrink-0">
          <div className="flex items-center justify-center rounded-sm shrink-0 bg-avatar-teal size-5">
            <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
              C
            </div>
          </div>
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
            Charlie Lamb
          </div>
        </div>
      </div>
      <div className="grow basis-0 flex rounded-panel overflow-clip [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-panel">
        <div className="w-85 shrink-0 flex flex-col [box-shadow:var(--color-border-subtle)_-0.5px_0px_0px_inset]">
          <div className="h-13 flex items-center shrink-0 pr-3 pl-5 gap-2">
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
              Inbox
            </div>
            <div className="grow" />
            <div className="flex items-center justify-center shrink-0 size-7">
              <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M3 4.5h10M5 8h6M7 11.5h2" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </div>
          </div>
          <div className="flex flex-col pb-2 gap-0.5 px-2">
            <div className="flex items-center h-9 shrink-0 px-3 gap-2">
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                Needs you
              </div>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-subtle text-xs/4">
                5
              </div>
            </div>
            <div className="flex flex-col py-2.5 px-3 rounded-md gap-1.5">
              <div className="items-center flex gap-2.5">
                <div className="grow shrink basis-0 min-w-0 overflow-clip whitespace-nowrap">
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                    Rate-limit Slack backfill per org
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  12m
                </div>
              </div>
              <div className="items-center flex gap-1.5">
                <div className="items-center flex shrink-0 justify-center rounded-[5px] bg-avatar-gold size-4">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                    D
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
                  Dan asked you to review #1192
                </div>
                <div className="shrink-0 w-1.5" />
                <svg width="13" height="13" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink-muted)" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  avazal
                </div>
              </div>
            </div>
            <div className="flex flex-col py-2.5 px-3 rounded-md gap-1.5">
              <div className="items-center flex gap-2.5">
                <div className="grow shrink basis-0 min-w-0 overflow-clip whitespace-nowrap">
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                    Can Globex get the export fix this week?
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  9m
                </div>
              </div>
              <div className="items-center flex gap-1.5">
                <div className="items-center flex shrink-0 justify-center rounded-[5px] [background-color:var(--color-chip)] size-4">
                  <svg width="9" height="9" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="m12 1.608 12 20.784H0Z" fill="var(--color-ink)" />
                  </svg>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
                  #1187 is live, tell Maya
                </div>
                <div className="shrink-0 w-1.5" />
                <svg width="13" height="13" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                  <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                  <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                  <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  # support
                </div>
              </div>
            </div>
            <div className="flex flex-col py-2.5 px-3 rounded-md gap-1.5 [background-color:var(--color-selected)]">
              <div className="items-center flex gap-2.5">
                <div className="grow shrink basis-0 min-w-0 overflow-clip whitespace-nowrap">
                  <div className="whitespace-pre text-ellipsis font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5 line-clamp-1">
                    Can you check the Acme webhook retries before their call?
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-muted text-xs/4">
                  4m
                </div>
              </div>
              <div className="items-center flex gap-1.5">
                <div className="items-center flex shrink-0 justify-center rounded-[5px] bg-avatar-rose size-4">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                    M
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
                  Maya asked you
                </div>
                <div className="shrink-0 w-1.5" />
                <svg width="13" height="13" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                  <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                  <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                  <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  # support
                </div>
              </div>
            </div>
            <div className="flex flex-col py-2.5 px-3 rounded-md gap-1.5">
              <div className="items-center flex gap-2.5">
                <div className="grow shrink basis-0 min-w-0 overflow-clip whitespace-nowrap">
                  <div className="whitespace-pre text-ellipsis font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5 line-clamp-1">
                    Does the export fix cover scheduled exports?
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  2h
                </div>
              </div>
              <div className="items-center flex gap-1.5">
                <div className="items-center flex shrink-0 justify-center rounded-[5px] [background-color:var(--color-chip)] size-4">
                  <svg width="11" height="11" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M9.5 4.2l.6-.6a2.4 2.4 0 0 1 3.4 3.4l-.6.6M6.5 11.8l-.6.6a2.4 2.4 0 0 1-3.4-3.4l.6-.6M2.5 2.5l11 11" fill="none" stroke="var(--color-ink-secondary)" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
                  No longer linked to ENG-409
                </div>
                <div className="shrink-0 w-1.5" />
                <svg width="13" height="13" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                  <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                  <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                  <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  # eng
                </div>
              </div>
            </div>
            <div className="flex flex-col py-2.5 px-3 rounded-md gap-1.5">
              <div className="items-center flex gap-2.5">
                <div className="grow shrink basis-0 min-w-0 overflow-clip whitespace-nowrap">
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-secondary text-sm/5">
                    Is the SOC 2 report ready for Northwind?
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  1d
                </div>
              </div>
              <div className="items-center flex gap-1.5">
                <div className="items-center flex shrink-0 justify-center rounded-[5px] bg-avatar-rose size-4">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                    M
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  Maya asked you
                </div>
                <div className="shrink-0 w-1.5" />
                <svg width="13" height="13" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                  <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                  <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                  <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  # support
                </div>
              </div>
            </div>
            <div className="flex items-center h-9 shrink-0 px-3 gap-2 mt-2">
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                Waiting
              </div>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-subtle text-xs/4">
                4
              </div>
            </div>
            <div className="flex flex-col py-2.5 px-3 rounded-md gap-1.5">
              <div className="items-center flex gap-2.5">
                <div className="grow shrink basis-0 min-w-0 overflow-clip whitespace-nowrap">
                  <div className="whitespace-pre text-ellipsis font-['Inter',system-ui,sans-serif] text-ink-secondary text-sm/5 line-clamp-1">
                    Any date for SSO? Halcyon won't renew without it
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  1d
                </div>
              </div>
              <div className="items-center flex gap-1.5">
                <div className="items-center flex shrink-0 justify-center rounded-[5px] bg-avatar-teal size-4">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                    I
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  Waiting on ENG-415
                </div>
                <div className="shrink-0 w-1.5" />
                <svg width="13" height="13" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                  <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                  <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                  <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  # sales
                </div>
              </div>
            </div>
            <div className="flex flex-col py-2.5 px-3 rounded-md gap-1.5">
              <div className="items-center flex gap-2.5">
                <div className="grow shrink basis-0 min-w-0 overflow-clip whitespace-nowrap">
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-secondary text-sm/5">
                    Can Acme's refunds stop firing twice?
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  2d
                </div>
              </div>
              <div className="items-center flex gap-1.5">
                <div className="items-center flex shrink-0 justify-center rounded-[5px] bg-avatar-rose size-4">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                    M
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  Waiting on ENG-412
                </div>
                <div className="shrink-0 w-1.5" />
                <svg width="13" height="13" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                  <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                  <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                  <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  # support
                </div>
              </div>
            </div>
            <div className="flex flex-col py-2.5 px-3 rounded-md gap-1.5">
              <div className="items-center flex gap-2.5">
                <div className="grow shrink basis-0 min-w-0 overflow-clip whitespace-nowrap">
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-secondary text-sm/5">
                    Will the backfill skip archived channels?
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  3d
                </div>
              </div>
              <div className="items-center flex gap-1.5">
                <div className="items-center flex shrink-0 justify-center rounded-[5px] bg-avatar-cobalt size-4">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                    P
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  Waiting on ENG-418
                </div>
                <div className="shrink-0 w-1.5" />
                <svg width="13" height="13" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                  <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                  <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                  <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  # eng
                </div>
              </div>
            </div>
            <div className="flex flex-col py-2.5 px-3 rounded-md gap-1.5">
              <div className="items-center flex gap-2.5">
                <div className="grow shrink basis-0 min-w-0 overflow-clip whitespace-nowrap">
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-secondary text-sm/5">
                    Can the digest skip weekends?
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  4d
                </div>
              </div>
              <div className="items-center flex gap-1.5">
                <div className="items-center flex shrink-0 justify-center rounded-[5px] bg-avatar-gold size-4">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                    D
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  Waiting on ENG-424
                </div>
                <div className="shrink-0 w-1.5" />
                <svg width="13" height="13" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                  <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                  <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                  <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  # eng
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="grow basis-0 flex flex-col min-w-0">
          <div className="h-13 shrink-0 flex items-center pr-3 pl-5 gap-2">
            <svg width="10" height="10" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', width: '14px', height: '14px', flexShrink: 0 }}>
              <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
              <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
              <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
              <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
              # support
            </div>
            <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="m6 4 4 4-4 4" fill="none" stroke="var(--color-ink-ghost)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
              Acme webhook retries
            </div>
            <div className="grow" />
            <div className="flex items-center gap-0.5">
              <div className="flex items-center justify-center rounded-[7px] shrink-0 size-7">
                <svg width="15" height="15" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                  <circle cx="8" cy="8" r="5.75" fill="none" stroke="var(--color-ink-faint)" strokeWidth="1.3" />
                  <path d="M8 5.2v3l1.9 1.2" fill="none" stroke="var(--color-ink-faint)" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="flex items-center justify-center rounded-[7px] shrink-0 size-7">
                <svg width="15" height="15" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                  <path d="M6.9 9.1a2.3 2.3 0 0 0 3.3 0l2.1-2.1a2.3 2.3 0 0 0-3.3-3.3l-.7.7M9.1 6.9a2.3 2.3 0 0 0-3.3 0L3.7 9a2.3 2.3 0 0 0 3.3 3.3l.7-.7" fill="none" stroke="var(--color-ink-faint)" strokeWidth="1.3" strokeLinecap="round" />
                </svg>
              </div>
            </div>
            <div className="w-px h-4 ml-2 mr-2.5 shrink-0 [background-color:var(--color-border-subtle)]" />
            <div className="flex items-center h-7 pr-1.25 pl-2.25 rounded-md gap-1.75 [box-shadow:#FFFFFF17_0px_0px_0px_0.5px_inset,#FFFFFF0A_0px_1px_0px_inset] bg-[#FFFFFF0E]">
              <svg width="13" height="13" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="m3.6 8.4 2.9 2.9 5.9-6.6" fill="none" stroke="var(--color-ink-secondary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <div className="tracking-[-0.005em] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Done
              </div>
              <div className="flex items-center justify-center min-w-4.5 h-4.5 px-1.25 rounded-[5px] [box-shadow:#FFFFFF0F_0px_0px_0px_0.5px_inset,#00000059_0px_-1px_0px_inset] bg-[#FFFFFF12]">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-2xs/3">
                  E
                </div>
              </div>
            </div>
          </div>
          <div className="h-9 shrink-0 flex items-center pr-3 pl-5 gap-4 [box-shadow:var(--color-border)_0px_-0.5px_0px_inset,var(--color-border-subtle)_0px_0.5px_0px_inset]">
            <div className="flex items-center h-9 gap-1.5 [box-shadow:var(--color-ink)_0px_-1.5px_0px_inset]">
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <circle cx="4" cy="3.8" r="1.6" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" />
                <circle cx="4" cy="12.2" r="1.6" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" />
                <path d="M4 5.4v5.2M7.5 3.8h6M7.5 8h4M7.5 12.2h6" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                Activity
              </div>
            </div>
            <div className="flex items-center h-9 gap-1.5">
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M8 2.4a5.6 5.6 0 0 0-4.9 8.3l-.7 2.9 2.9-.7A5.6 5.6 0 1 0 8 2.4Z" fill="none" stroke="var(--color-ink-faint)" strokeWidth="1.4" strokeLinejoin="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-label/4.5">
                Thread
              </div>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-subtle text-label/4.5">
                5
              </div>
            </div>
            <div className="flex items-center h-9 gap-1.5">
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-ink-faint)" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-label/4.5">
                Linked
              </div>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-subtle text-label/4.5">
                4
              </div>
            </div>
            <div className="flex items-center h-9 gap-1.5">
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M10.8 5.2 6.3 9.7a1.3 1.3 0 0 0 1.9 1.9l4.6-4.6a2.7 2.7 0 0 0-3.8-3.8L4.3 7.9a4 4 0 0 0 5.7 5.7l3.3-3.3" fill="none" stroke="var(--color-ink-faint)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-label/4.5">
                Files
              </div>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-subtle text-label/4.5">
                2
              </div>
            </div>
            <div className="w-px h-3.5 ml-0.5 -mr-1 shrink-0 bg-line-strong" />
            <div className="flex items-center h-6 px-2 rounded-sm gap-1.5 bg-alpha-4">
              <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', width: '12px', height: '12px', flexShrink: 0 }}>
                <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" fill="var(--color-ink)" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-secondary text-xs/4">
                ENG-412
              </div>
            </div>
            <div className="flex items-center h-6 px-2 rounded-sm gap-1.5 bg-alpha-4">
              <svg width="10" height="10" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', width: '12px', height: '12px', flexShrink: 0 }}>
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.930 0-1.31.465-2.38 1.235-3.220-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-secondary text-xs/4">
                #1191
              </div>
            </div>
            <div className="flex items-center justify-center -ml-2 shrink-0 size-6">
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M8 3.5v9M3.5 8h9" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </div>
          </div>
          <div className="grow basis-0 min-h-0 flex flex-col pt-7 overflow-clip items-start px-5">
            <div className="flex flex-col max-w-190 gap-2 w-190">
              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center rounded-[5px] shrink-0 bg-avatar-rose size-4.5">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
                    M
                  </div>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  <span className="text-ink font-[500]">Maya</span> asked you in # support · 4m ago
                </div>
              </div>
              <div className="tracking-[-0.012em] font-['Inter',system-ui,sans-serif] font-[600] text-ink text-page/7">
                Can you check the Acme webhook retries before their call?
              </div>
              <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                Started Monday in # eng · 12 events across Slack, Linear and GitHub
              </div>
            </div>
            <div className="flex flex-col w-190 mt-7 relative">
              <div className="flex items-center h-7 mb-1.5 gap-3 relative shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
                  Monday
                </div>
                <div className="grow h-px [background-color:var(--color-border-subtle)]" />
              </div>
              <div className="flex items-center min-h-8.5 gap-3.5 relative">
                <div className="shrink-0 flex items-center justify-center rounded-panel [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-panel size-5.75">
                  <svg width="11" height="11" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" fill="var(--color-ink-secondary)" />
                  </svg>
                </div>
                <div className="grow shrink basis-0 font-['Inter',system-ui,sans-serif] text-ink-muted text-label/5">
                  <span className="text-ink font-[500]">Dan</span> created <span className="text-ink-body font-[500]">ENG-412</span> Retry failed webhooks once
                </div>
                <div className="font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-subtle text-xs/4">
                  4:40 PM
                </div>
              </div>
              <div className="flex py-1.75 gap-3.5 relative">
                <div className="shrink-0 flex items-center justify-center rounded-panel [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-panel size-5.75">
                  <div className="flex items-center justify-center rounded-[5px] shrink-0 bg-avatar-gold size-3.75">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[8px]/2.5">
                      D
                    </div>
                  </div>
                </div>
                <div className="grow shrink basis-0 flex flex-col pt-0.5 gap-0.75">
                  <div className="flex items-center">
                    <div className="grow shrink basis-0 font-['Inter',system-ui,sans-serif] text-ink-muted text-label/5">
                      <span className="text-ink font-[500]">Dan</span> in <span className="text-ink-body font-[500]"># eng</span>
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink-subtle text-xs/4">
                      4:58 PM
                    </div>
                  </div>
                  <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-sm/5.25">
                    webhook retries are firing twice on refunds, picking it up
                  </div>
                </div>
              </div>
              <div className="absolute left-2.75 top-11 bottom-10 w-px [background-color:var(--color-border)]" />
              <div className="flex items-center py-2 gap-3.5 relative">
                <div className="w-5.75 shrink-0 flex flex-col items-center py-1 gap-0.75 bg-panel">
                  <div className="rounded-[2px] shrink-0 bg-ink-ghost size-0.75" />
                  <div className="rounded-[2px] shrink-0 bg-ink-ghost size-0.75" />
                  <div className="rounded-[2px] shrink-0 bg-ink-ghost size-0.75" />
                </div>
                <div className="flex items-center h-7 px-2.5 rounded-[7px] gap-2 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
                    Show 6 more
                  </div>
                  <div className="font-['Inter',system-ui,sans-serif] text-ink-subtle text-label/4.5">
                    3 replies, moved to In progress, 2 commits
                  </div>
                </div>
              </div>
              <div className="flex items-center h-7 mt-2.5 mb-1.5 gap-3 relative shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
                  Today
                </div>
                <div className="grow h-px [background-color:var(--color-border-subtle)]" />
              </div>
              <div className="flex py-1.75 gap-3.5 relative">
                <div className="shrink-0 flex items-center justify-center rounded-panel [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-panel size-5.75">
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="4.5" cy="4" r="1.6" fill="none" stroke="var(--color-ink-secondary)" strokeWidth="1.4" />
                    <circle cx="4.5" cy="12" r="1.6" fill="none" stroke="var(--color-ink-secondary)" strokeWidth="1.4" />
                    <circle cx="11.5" cy="12" r="1.6" fill="none" stroke="var(--color-ink-secondary)" strokeWidth="1.4" />
                    <path d="M4.5 5.6v4.8M11.5 10.4V7a2 2 0 0 0-2-2H8" fill="none" stroke="var(--color-ink-secondary)" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="grow shrink basis-0 flex flex-col pt-0.5 gap-2">
                  <div className="flex items-center">
                    <div className="grow shrink basis-0 font-['Inter',system-ui,sans-serif] text-ink-muted text-label/5">
                      <span className="text-ink font-[500]">Dan</span> opened a pull request
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink-subtle text-xs/4">
                      9:12 AM
                    </div>
                  </div>
                  <div className="flex items-center w-115 h-10 px-3 rounded-md gap-2.5 shrink-0 [box-shadow:var(--color-line-strong)_0px_0px_0px_0.5px_inset] bg-fill-card">
                    <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                      #1191
                    </div>
                    <div className="grow font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                      Dedupe refund webhook retries
                    </div>
                    <div className="rounded-[3px] shrink-0 bg-destructive size-1.5" />
                    <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-xs/4">
                      Checks failing
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex py-1.75 gap-3.5 relative">
                <div className="shrink-0 flex items-center justify-center rounded-panel [box-shadow:var(--color-border)_0px_0px_0px_1px_inset] bg-panel size-5.75">
                  <div className="flex items-center justify-center rounded-[5px] shrink-0 bg-avatar-rose size-3.75">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[8px]/2.5">
                      M
                    </div>
                  </div>
                </div>
                <div className="grow shrink basis-0 flex flex-col pt-0.5 gap-0.75">
                  <div className="flex items-center">
                    <div className="grow shrink basis-0 font-['Inter',system-ui,sans-serif] text-ink-muted text-label/5">
                      <span className="text-ink font-[500]">Maya</span> in <span className="text-ink-body font-[500]"># support</span>
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink-subtle text-xs/4">
                      10:46 AM
                    </div>
                  </div>
                  <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-sm/5.25">
                    Acme say refunds fired twice again this morning. They’re on a call with us at 2.
                  </div>
                  <div className="flex items-center mt-1 gap-1.5">
                    <div className="flex items-center justify-center rounded-xs shrink-0 bg-avatar-gold size-3.5">
                      <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[8px]/2.5">
                        D
                      </div>
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                      <span className="text-ink-secondary font-[500]">Dan</span> That’s the retry path, fix is in review.
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex mt-1.5 rounded-lg gap-3.5 relative py-3">
                <div className="shrink-0 flex items-center justify-center rounded-panel [box-shadow:var(--color-edge)_0px_0px_0px_1px_inset] bg-panel size-5.75">
                  <div className="flex items-center justify-center rounded-[5px] shrink-0 bg-avatar-rose size-3.75">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[8px]/2.5">
                      M
                    </div>
                  </div>
                </div>
                <div className="grow shrink basis-0 flex flex-col pt-0.5 gap-1">
                  <div className="flex items-center">
                    <div className="grow shrink basis-0 font-['Inter',system-ui,sans-serif] text-ink-muted text-label/5">
                      <span className="text-ink font-[500]">Maya</span> asked you in <span className="text-ink-body font-[500]"># support</span>
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink-secondary text-xs/4">
                      10:48 AM
                    </div>
                  </div>
                  <div className="font-['Inter',system-ui,sans-serif] text-ink text-title/5.75">
                    <span className="text-attention font-[500]">@Charlie</span> can you check the Acme webhook retries before their call?
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="shrink-0 flex items-center h-14 gap-2 pr-3 pl-5 [box-shadow:var(--color-border-subtle)_0px_0.5px_0px_inset]">
            <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <circle cx="8" cy="8" r="5.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <circle cx="8" cy="8" r="1.6" fill="var(--color-icon)" />
            </svg>
            <div className="grow font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
              Leaves your inbox when you reply in # support or ENG-412 ships
            </div>
            <div className="items-center flex h-7 shrink-0 px-3 rounded-[7px] gap-2 bg-brand">
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-primary-foreground text-label/4.5">
                Open in Slack
              </div>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-[#FFFFFFA6] text-xs/4">
                ⌘↵
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
