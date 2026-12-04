export default function Board() {
  return (
    <div className="[font-synthesis:none] wrap-anywhere flex overflow-clip w-360 h-225 pr-2 py-2 bg-background antialiased text-xs/4">
      <div className="w-58 shrink-0 flex flex-col py-1 px-3">
        <div className="flex items-center h-10 px-2 gap-2.25 shrink-0">
          <div className="flex items-center justify-center shrink-0 rounded-sm bg-ink size-5">
            <div className="rounded-xs shrink-0 [box-shadow:var(--color-background)_0px_0px_0px_2px_inset] size-2" />
          </div>
          <div className="tracking-[-0.01em] font-['Inter',system-ui,sans-serif] font-[600] text-ink text-sm/5">
            Autumn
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
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M1.5 8h3l2-5 3 10 2-5h3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Log
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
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
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0 [background-color:var(--color-selected)]">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M9 1.8 3.6 9h4.1l-.7 5.2L12.4 7H8.3L9 1.8Z" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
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
      <div className="flex flex-col min-w-0 grow basis-[0%] rounded-panel overflow-clip [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-panel">
        <div className="flex items-center h-13 shrink-0 pr-4 pl-6 gap-2 [box-shadow:var(--color-border-subtle)_0px_-0.5px_0px_inset]">
          <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-sm/5">
            Triggers
          </div>
          <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
            <path d="m6 4 4 4-4 4" fill="none" stroke="var(--color-ink-subtle)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
            New trigger
          </div>
          <div className="grow basis-[0%]" />
        </div>
        <div className="flex min-h-0 grow basis-[0%]">
          <div className="flex flex-col min-w-0 grow basis-[0%] pt-9 px-14">
            <div className="tracking-[-0.02em] font-['Inter',system-ui,sans-serif] font-[600] text-ink text-heading/7.5">
              Deploy failure triage
            </div>
            <div className="flex flex-col mt-5 rounded-lg [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-alpha-4">
              <div className="pt-3.5 pb-4.5 px-3.5">
                <div className="font-['Inter',system-ui,sans-serif] text-ink-body text-sm/5.25">
                  When a production deploy fails, find the commit that most likely broke it and DM me a short fix plan with links to both.
                </div>
              </div>
              <div className="flex items-center pr-2 pl-2.5 gap-1.5 py-2">
                <div className="flex items-center h-6.5 px-2 rounded-[7px] gap-1.5 [background-color:var(--color-chip)]">
                  <div className="items-center flex gap-1">
                    <svg width="11" height="11" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                      <path d="m12 1.608 12 20.784H0Z" fill="var(--color-ink)" />
                    </svg>
                    <svg width="12" height="12" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.930 0-1.310.465-2.380 1.235-3.220-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.300 1.230.960-.267 1.980-.399 3-.405 1.020.006 2.040.138 3 .405 2.280-1.552 3.285-1.230 3.285-1.230.645 1.653.240 2.873.120 3.176.765.840 1.230 1.910 1.230 3.220 0 4.610-2.805 5.625-5.475 5.920.420.360.810 1.096.810 2.220 0 1.606-.015 2.896-.015 3.286 0 .315.210.690.825.570C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
                    </svg>
                  </div>
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-xs/4">
                    2 triggers
                  </div>
                  <svg width="11" height="11" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="flex items-center h-6.5 px-2 rounded-[7px] gap-1.5">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                    Opus 5.5
                  </div>
                  <svg width="11" height="11" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="grow basis-[0%]" />
                <div className="flex items-center h-7 px-3 rounded-md bg-brand">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-primary-foreground text-label/4.5">
                    Create
                  </div>
                </div>
              </div>
            </div>
            <div className="flex pt-1.5 pl-0.5">
              <div className="flex flex-col w-75 p-1 rounded-lg shrink-0 [box-shadow:var(--color-edge)_0px_0px_0px_0.5px_inset,#00000073_0px_16px_40px] [background-color:var(--color-menu)]">
                <div className="items-center flex h-8.5 px-2 gap-2 shrink-0">
                  <svg width="13" height="13" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <circle cx="7" cy="7" r="4.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
                    <path d="m10.5 10.5 3 3" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                    Search triggers
                  </div>
                </div>
                <div className="items-center flex h-7 pt-1 shrink-0 px-2">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
                    Vercel
                  </div>
                </div>
                <div className="items-center flex h-8 px-2 rounded-sm gap-2.5 shrink-0 [background-color:var(--color-menu-selected)]">
                  <div className="items-center flex shrink-0 justify-center rounded-xs bg-ink size-3.5">
                    <svg width="10" height="10" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                      <path d="m3.5 8.5 3 3 6-7" fill="none" stroke="var(--color-background)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <svg width="12" height="12" viewBox="-1 -1 26 26" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                    <path d="m12 1.608 12 20.784H0Z" fill="var(--color-ink)" />
                  </svg>
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                    Deploy failed
                  </div>
                </div>
                <div className="items-center flex h-8 px-2 rounded-sm gap-2.5 shrink-0">
                  <div className="shrink-0 rounded-xs [box-shadow:var(--color-edge)_0px_0px_0px_1px_inset] size-3.5" />
                  <svg width="12" height="12" viewBox="-1 -1 26 26" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                    <path d="m12 1.608 12 20.784H0Z" fill="var(--color-ink)" />
                  </svg>
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
                    Deployed to production
                  </div>
                </div>
                <div className="items-center flex h-7 pt-1 shrink-0 px-2">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
                    GitHub
                  </div>
                </div>
                <div className="items-center flex h-8 px-2 rounded-sm gap-2.5 shrink-0">
                  <div className="items-center flex shrink-0 justify-center rounded-xs bg-ink size-3.5">
                    <svg width="10" height="10" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                      <path d="m3.5 8.5 3 3 6-7" fill="none" stroke="var(--color-background)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <svg width="12" height="12" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.930 0-1.310.465-2.380 1.235-3.220-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.300 1.230.960-.267 1.980-.399 3-.405 1.020.006 2.040.138 3 .405 2.280-1.552 3.285-1.230 3.285-1.230.645 1.653.240 2.873.120 3.176.765.840 1.230 1.910 1.230 3.220 0 4.610-2.805 5.625-5.475 5.920.420.360.810 1.096.810 2.220 0 1.606-.015 2.896-.015 3.286 0 .315.210.690.825.570C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
                  </svg>
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                    Check run failed
                  </div>
                </div>
                <div className="items-center flex h-8 px-2 rounded-sm gap-2.5 shrink-0">
                  <div className="shrink-0 rounded-xs [box-shadow:var(--color-edge)_0px_0px_0px_1px_inset] size-3.5" />
                  <svg width="12" height="12" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.930 0-1.310.465-2.380 1.235-3.220-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.300 1.230.960-.267 1.980-.399 3-.405 1.020.006 2.040.138 3 .405 2.280-1.552 3.285-1.230 3.285-1.230.645 1.653.240 2.873.120 3.176.765.840 1.230 1.910 1.230 3.220 0 4.610-2.805 5.625-5.475 5.920.420.360.810 1.096.810 2.220 0 1.606-.015 2.896-.015 3.286 0 .315.210.690.825.570C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
                  </svg>
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
                    Pull request merged
                  </div>
                </div>
                <div className="items-center flex h-8 px-2 rounded-sm gap-2.5 shrink-0">
                  <div className="shrink-0 rounded-xs [box-shadow:var(--color-edge)_0px_0px_0px_1px_inset] size-3.5" />
                  <svg width="12" height="12" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.930 0-1.310.465-2.380 1.235-3.220-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.300 1.230.960-.267 1.980-.399 3-.405 1.020.006 2.040.138 3 .405 2.280-1.552 3.285-1.230 3.285-1.230.645 1.653.240 2.873.120 3.176.765.840 1.230 1.910 1.230 3.220 0 4.610-2.805 5.625-5.475 5.920.420.360.810 1.096.810 2.220 0 1.606-.015 2.896-.015 3.286 0 .315.210.690.825.570C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
                  </svg>
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
                    Review requested
                  </div>
                </div>
                <div className="items-center flex h-7 pt-1 shrink-0 px-2">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
                    Linear
                  </div>
                </div>
                <div className="items-center flex h-8 px-2 rounded-sm gap-2.5 shrink-0">
                  <div className="shrink-0 rounded-xs [box-shadow:var(--color-edge)_0px_0px_0px_1px_inset] size-3.5" />
                  <svg width="12" height="12" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" fill="var(--color-ink)" />
                  </svg>
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
                    Issue moved
                  </div>
                </div>
                <div className="items-center flex h-7 pt-1 shrink-0 px-2">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] [color:var(--color-ink-faint)] text-xs/4">
                    Slack
                  </div>
                </div>
                <div className="items-center flex h-8 px-2 rounded-sm gap-2.5 shrink-0">
                  <div className="shrink-0 rounded-xs [box-shadow:var(--color-edge)_0px_0px_0px_1px_inset] size-3.5" />
                  <svg width="12" height="12" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                    <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                    <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                    <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
                  </svg>
                  <div className="whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-body text-label/4.5">
                    Message in a channel
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="flex flex-col w-75 shrink-0 py-7 px-6 [box-shadow:var(--color-border-subtle)_0.5px_0px_0px_inset]">
            <div className="flex flex-col">
              <div className="flex items-center h-8 shrink-0">
                <div className="w-24 shrink-0 font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  Owner
                </div>
                <div className="flex items-center gap-1.75">
                  <div className="flex items-center justify-center rounded-[5px] shrink-0 bg-avatar-teal size-4.5">
                    <div className="font-['Inter',system-ui,sans-serif] font-[600] text-avatar-ink text-[9px]/3">
                      C
                    </div>
                  </div>
                  <div className="font-['Inter',system-ui,sans-serif] text-ink text-label/4.5">
                    Charlie
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
