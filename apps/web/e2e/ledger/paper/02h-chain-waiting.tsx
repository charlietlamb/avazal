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
          <div className="items-center flex shrink-0 h-7.5 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
              <path d="M2 9.2 3.7 3.6a1 1 0 0 1 1-.7h6.6a1 1 0 0 1 1 .7L14 9.2V12a1.2 1.2 0 0 1-1.2 1.2H3.2A1.2 1.2 0 0 1 2 12V9.2Zm0 0h3.3l.9 1.6h3.6l.9-1.6H14" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
            <div className="grow font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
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
          <div className="items-center flex shrink-0 h-7.5 px-2 rounded-[7px] gap-2.5 [background-color:var(--color-selected)]">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
              <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
              Chains
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <circle cx="6" cy="5.5" r="2.3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <path d="M1.8 13c.6-2.2 2.200-3.300 4.200-3.300s3.600 1.100 4.200 3.300M10.6 3.4a2.3 2.3 0 0 1 0 4.3M12 9.9c1.2.5 1.9 1.5 2.2 3.1" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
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
      <div className="min-w-0 flex flex-col grow basis-[0%] rounded-panel overflow-clip [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-panel">
        <div className="flex items-center h-13 shrink-0 pr-4 pl-6 gap-2 [box-shadow:var(--color-border-subtle)_0px_-0.5px_0px_inset]">
          <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-sm/5">
            Chains
          </div>
          <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
            <path d="m6 4 4 4-4 4" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
            ENG-412
          </div>
          <div className="grow basis-[0%]" />
          <div className="flex items-center justify-center shrink-0 size-7">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
          <div className="flex items-center justify-center shrink-0 size-7">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <circle cx="3.5" cy="8" r="1.1" fill="var(--color-icon)" />
              <circle cx="8" cy="8" r="1.1" fill="var(--color-icon)" />
              <circle cx="12.5" cy="8" r="1.1" fill="var(--color-icon)" />
            </svg>
          </div>
        </div>
        <div className="min-h-0 flex grow basis-[0%]">
          <div className="min-w-0 flex flex-col grow basis-[0%] pt-9 px-14">
            <div className="flex items-center gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" fill="var(--color-ink)" />
              </svg>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-label/4.5">
                ENG-412
              </div>
              <div className="flex items-center h-5 ml-1 px-1.5 rounded-sm gap-1.5 [background-color:var(--color-chip)]">
                <div className="rounded-[3px] shrink-0 bg-warning size-1.5" />
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-secondary text-xs/4">
                  In progress
                </div>
              </div>
            </div>
            <div className="tracking-[-0.02em] mt-2.5 font-['Inter',system-ui,sans-serif] font-[600] text-ink text-heading/7.5">
              Retry failed webhooks once
            </div>
            <div className="flex flex-col pt-4.5">
              <div className="flex">
                <div className="w-21 shrink-0 pt-2.5">
                  <div className="font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-subtle text-xs/4">
                    Wed 17:22
                  </div>
                </div>
                <div className="w-5 shrink-0 flex flex-col items-center">
                  <div className="h-3.5 w-px shrink-0" />
                  <div className="shrink-0 rounded-xs [box-shadow:var(--color-ink-subtle)_0px_0px_0px_1.5px_inset] bg-panel size-2" />
                  <div className="w-px grow basis-[0%] bg-line-strong" />
                </div>
                <div className="min-w-0 flex flex-col grow basis-[0%] pt-1.5 pb-4 pl-3.5">
                  <div className="flex items-center h-6 gap-1.75 shrink-0">
                    <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                      <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.020 0 0 1-9.824-9.824Z" fill="var(--color-ink)" />
                    </svg>
                    <div className="flex items-center justify-center shrink-0 ml-0.75 rounded-[5px] bg-avatar-gold size-4.5">
                      <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                        D
                      </div>
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                      Dan
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-sm/5">
                      created the ticket
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex">
                <div className="w-21 shrink-0 pt-2.5">
                  <div className="font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-subtle text-xs/4">
                    Thu 09:20
                  </div>
                </div>
                <div className="w-5 shrink-0 flex flex-col items-center">
                  <div className="h-3.5 w-px shrink-0 bg-line-strong" />
                  <div className="shrink-0 rounded-xs [box-shadow:var(--color-ink-subtle)_0px_0px_0px_1.5px_inset] bg-panel size-2" />
                  <div className="w-px grow basis-[0%] bg-line-strong" />
                </div>
                <div className="min-w-0 flex flex-col grow basis-[0%] pt-1.5 pb-4 pl-3.5">
                  <div className="flex items-center h-6 gap-1.75 shrink-0">
                    <div className="shrink-0 rounded-[3px] bg-size-[100%_100%] bg-position-[50%] bg-no-repeat size-3.5" style={{ backgroundImage: 'url(https://app.paper.design/file-assets/01M8Z6DZS7FB74MRE855AEDH5M/2RSQZ5PB11Y9QP15B6CFA8JPPQ.png)' }} />
                    <div className="shrink-0 ml-0.75 size-4.5" />
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                      Capy
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-sm/5">
                      picked it up in a session
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex">
                <div className="w-21 shrink-0 pt-2.5">
                  <div className="font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-subtle text-xs/4">
                    Thu 09:58
                  </div>
                </div>
                <div className="w-5 shrink-0 flex flex-col items-center">
                  <div className="h-3.5 w-px shrink-0 bg-line-strong" />
                  <div className="shrink-0 rounded-xs [box-shadow:var(--color-ink-subtle)_0px_0px_0px_1.5px_inset] bg-panel size-2" />
                  <div className="w-px grow basis-[0%] bg-line-strong" />
                </div>
                <div className="min-w-0 flex flex-col grow basis-[0%] pt-1.5 pb-4 pl-3.5">
                  <div className="flex items-center h-6 gap-1.75 shrink-0">
                    <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.040-3.338.724-4.042-1.610-4.042-1.610C4.422 18.070 3.633 17.700 3.633 17.700c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.070 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.760-1.605-2.665-.300-5.466-1.332-5.466-5.930 0-1.310.465-2.380 1.235-3.220-.135-.303-.540-1.523.105-3.176 0 0 1.005-.322 3.300 1.230.960-.267 1.980-.399 3-.405 1.020.006 2.040.138 3 .405 2.280-1.552 3.285-1.230 3.285-1.230.645 1.653.240 2.873.120 3.176.765.840 1.230 1.910 1.230 3.220 0 4.610-2.805 5.625-5.475 5.920.420.360.810 1.096.810 2.220 0 1.606-.015 2.896-.015 3.286 0 .315.210.690.825.570C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
                    </svg>
                    <div className="flex items-center justify-center shrink-0 ml-0.75 rounded-[5px] bg-avatar-gold size-4.5">
                      <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                        D
                      </div>
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                      Dan
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-sm/5">
                      opened
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink text-sm/5">
                      #1191
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-sm/5">
                      from the session
                    </div>
                  </div>
                  <div className="flex items-center mt-2 h-9 [align-self:start] min-w-105 px-3 rounded-md gap-2.5 shrink-0 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
                    <svg width="13" height="13" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                      <circle cx="4.5" cy="3.5" r="1.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
                      <circle cx="4.5" cy="12.5" r="1.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
                      <circle cx="11.5" cy="12.5" r="1.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
                      <path d="M4.5 5v6M11.5 11V6.5a2 2 0 0 0-2-2H7.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
                    </svg>
                    <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
                      Dedupe refund webhook retries
                    </div>
                    <div className="font-['Geist_Mono',system-ui,sans-serif] [color:#8A8A8F] text-xs/4">
                      +86
                    </div>
                    <div className="font-['Geist_Mono',system-ui,sans-serif] [color:#8A8A8F] text-xs/4">
                      −12
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex">
                <div className="w-21 shrink-0 pt-2.5">
                  <div className="font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-subtle text-xs/4">
                    Thu 10:37
                  </div>
                </div>
                <div className="w-5 shrink-0 flex flex-col items-center">
                  <div className="h-3.5 w-px shrink-0 bg-line-strong" />
                  <div className="shrink-0 rounded-xs [box-shadow:var(--color-ink-subtle)_0px_0px_0px_1.5px_inset] bg-panel size-2" />
                  <div className="w-px grow basis-[0%] bg-line-strong" />
                </div>
                <div className="min-w-0 flex flex-col grow basis-[0%] pt-1.5 pb-4 pl-3.5">
                  <div className="flex items-center h-6 gap-1.75 shrink-0">
                    <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.930 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
                    </svg>
                    <div className="flex items-center justify-center shrink-0 ml-0.75 rounded-[5px] bg-avatar-cobalt size-4.5">
                      <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                        P
                      </div>
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                      Priya
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-sm/5">
                      approved
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex">
                <div className="w-21 shrink-0 pt-2.5">
                  <div className="font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-subtle text-xs/4">
                    Thu 10:48
                  </div>
                </div>
                <div className="w-5 shrink-0 flex flex-col items-center">
                  <div className="h-3.5 w-px shrink-0 bg-line-strong" />
                  <div className="shrink-0 rounded-xs [box-shadow:color-mix(var(--color-warning)_18%,transparent)_0px_0px_0px_3px] bg-warning size-2" />
                </div>
                <div className="min-w-0 flex flex-col grow basis-[0%] pt-1.5 pb-4 pl-3.5">
                  <div className="flex items-center h-6 gap-1.75 shrink-0">
                    <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0' }}>
                      <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                      <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                      <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                      <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
                    </svg>
                    <div className="flex items-center justify-center shrink-0 ml-0.75 rounded-[5px] bg-avatar-rose size-4.5">
                      <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                        M
                      </div>
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                      Maya
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-sm/5">
                      asked about it in
                    </div>
                    <div className="font-['Inter',system-ui,sans-serif] text-ink text-sm/5">
                      # support
                    </div>
                  </div>
                  <div className="mt-2 pl-3 py-0.5 [box-shadow:var(--color-line-strong)_2px_0px_0px_inset]">
                    <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-sm/5.25">
                      Acme say refunds fired twice again this morning, any update?
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="w-75 shrink-0 flex flex-col py-7 px-6 [box-shadow:var(--color-border-subtle)_0.5px_0px_0px_inset]">
            <div className="flex flex-col">
              <div className="flex items-center h-8 shrink-0">
                <div className="w-24 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  State
                </div>
                <div className="flex items-center gap-2">
                  <div className="rounded-[3px] shrink-0 bg-warning size-1.5" />
                  <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                    In progress
                  </div>
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0">
                <div className="w-24 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  People
                </div>
                <div className="flex items-center">
                  <div className="flex items-center justify-center rounded-sm shrink-0 [box-shadow:var(--color-panel)_0px_0px_0px_2px] bg-avatar-teal size-5">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
                      C
                    </div>
                  </div>
                  <div className="flex items-center justify-center rounded-sm shrink-0 -ml-0.75 [box-shadow:var(--color-panel)_0px_0px_0px_2px] bg-avatar-pink size-5">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
                      C
                    </div>
                  </div>
                  <div className="flex items-center justify-center rounded-sm shrink-0 -ml-0.75 [box-shadow:var(--color-panel)_0px_0px_0px_2px] bg-avatar-cobalt size-5">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
                      P
                    </div>
                  </div>
                  <div className="flex items-center justify-center rounded-sm shrink-0 -ml-0.75 [box-shadow:var(--color-panel)_0px_0px_0px_2px] bg-avatar-rose size-5">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[10px]/3">
                      M
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0">
                <div className="w-24 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Started
                </div>
                <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                  Wed at 17:22
                </div>
              </div>
            </div>
            <div className="flex flex-col pt-5">
              <div className="flex items-center h-7 shrink-0 gap-1.5">
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Linked
                </div>
                <div className="font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-subtle text-label/4.5">
                  3
                </div>
              </div>
              <div className="flex items-center h-8 px-2 rounded-[7px] gap-2 shrink-0 -mx-2">
                <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0', width: '14px', height: '14px' }}>
                  <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" fill="var(--color-ink)" />
                </svg>
                <div className="grow shrink basis-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  ENG-412
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  In progress
                </div>
              </div>
              <div className="flex items-center h-8 px-2 rounded-[7px] gap-2 shrink-0 -mx-2">
                <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0', width: '14px', height: '14px' }}>
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.930 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
                </svg>
                <div className="grow shrink basis-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  avazal#1191
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Open
                </div>
              </div>
              <div className="flex items-center h-8 px-2 rounded-[7px] gap-2 shrink-0 -mx-2">
                <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: '0', width: '14px', height: '14px' }}>
                  <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                  <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                  <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                  <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
                </svg>
                <div className="grow shrink basis-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  # support
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  3 messages
                </div>
              </div>
            </div>
            <div className="flex flex-col pt-5">
              <div className="flex items-center h-7 shrink-0 gap-1.5">
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Waiting
                </div>
                <div className="font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-subtle text-label/4.5">
                  3
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0 px-2 rounded-[7px] gap-2 -mx-2">
                <div className="flex items-center justify-center shrink-0 rounded-[5px] bg-avatar-rose size-4">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                    M
                  </div>
                </div>
                <div className="grow shrink basis-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Maya asked Charlie
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Needs reply
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0 px-2 rounded-[7px] gap-2 -mx-2">
                <div className="flex items-center justify-center shrink-0 rounded-[5px] bg-avatar-teal size-4">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                    I
                  </div>
                </div>
                <div className="grow shrink basis-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Ines asked Dan
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Needs reply
                </div>
              </div>
              <div className="flex items-center h-8 shrink-0 px-2 rounded-[7px] gap-2 -mx-2">
                <div className="flex items-center justify-center shrink-0 rounded-[5px] bg-avatar-rose size-4">
                  <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                    M
                  </div>
                </div>
                <div className="grow shrink basis-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Maya asked Charlie
                </div>
                <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Answered
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
