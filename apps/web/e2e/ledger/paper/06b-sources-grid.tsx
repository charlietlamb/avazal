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
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M9 1.8 3.6 9h4.1l-.7 5.2L12.4 7H8.3L9 1.8Z" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              Triggers
            </div>
          </div>
          <div className="flex items-center h-7.5 px-2 rounded-[7px] gap-2.5 shrink-0 [background-color:var(--color-selected)]">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
              <path d="M6 1.8v3M10 1.8v3M4 4.8h8v2.6a4 4 0 0 1-8 0V4.8ZM8 11.4v2.8" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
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
          <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
            Sources
          </div>
        </div>
        <div className="flex items-center h-14 shrink-0 pr-4 pl-6 gap-1.5 pt-1">
          <div className="flex items-center w-65 h-7 shrink-0 mr-1 px-2.5 rounded-[7px] gap-2 [box-shadow:var(--color-border)_0px_0px_0px_0.5px_inset] bg-alpha-4">
            <svg width="13" height="13" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <circle cx="7" cy="7" r="4.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" />
              <path d="m10.5 10.5 3 3" fill="none" stroke="var(--color-icon)" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
              Search sources
            </div>
          </div>
          <div className="flex items-center h-7 px-2.5 rounded-[7px] gap-1.5 [background-color:var(--color-chip)]">
            <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-xs/4">
              Status
            </div>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-xs/4">
              Any
            </div>
          </div>
          <div className="grow basis-[0%]" />
          <div className="items-center flex h-7 mr-1 p-0.5 rounded-[7px] gap-0.5 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
            <div className="items-center flex shrink-0 justify-center rounded-[5px] size-6">
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M3 4.5h10M3 8h10M3 11.5h10" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </div>
            <div className="items-center flex shrink-0 justify-center rounded-[5px] [background-color:var(--color-selected)] size-6">
              <svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" fill="none" stroke="var(--color-ink)" strokeWidth="1.3" />
                <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" fill="none" stroke="var(--color-ink)" strokeWidth="1.3" />
                <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" fill="none" stroke="var(--color-ink)" strokeWidth="1.3" />
                <rect x="9" y="9" width="4.5" height="4.5" rx="1" fill="none" stroke="var(--color-ink)" strokeWidth="1.3" />
              </svg>
            </div>
          </div>
          <div className="flex items-center h-7 px-2.5 rounded-[7px] gap-1.5 bg-brand">
            <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <path d="M8 3.5v9M3.5 8h9" fill="none" stroke="var(--color-primary-foreground)" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-primary-foreground text-label/4.5">
              Add source
            </div>
          </div>
        </div>
        <div className="flex flex-col min-h-0 grow basis-[0%] pt-3 px-6">
          <div className="items-center flex shrink-0 h-9 px-2 gap-3">
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
              Connected
            </div>
          </div>
          <div className="grid grid-cols-[repeat(3,minmax(0px,1fr))] pt-1 gap-3">
            <div className="flex flex-col p-4 rounded-lg gap-4 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
              <div className="items-center flex gap-2.5">
                <div className="items-center flex shrink-0 justify-center rounded-md [background-color:var(--color-chip)] size-8">
                  <svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                    <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                    <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                    <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
                  </svg>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                  Slack
                </div>
                <div className="grow" />
                <div className="items-center flex gap-1.5">
                  <div className="rounded-[3px] shrink-0 bg-destructive size-1.5" />
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-destructive text-xs/4">
                    Disconnected
                  </div>
                </div>
              </div>
              <div className="items-center flex h-7 gap-3 shrink-0">
                <div className="grow whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  Priya posted in # releases
                </div>
                <div className="items-center flex shrink-0 h-7 px-2.5 rounded-md [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                    Reconnect
                  </div>
                </div>
              </div>
            </div>
            <div className="flex flex-col p-4 rounded-lg gap-4 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
              <div className="items-center flex gap-2.5">
                <div className="items-center flex shrink-0 justify-center rounded-md [background-color:var(--color-chip)] size-8">
                  <svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.070 3.633 17.700 3.633 17.700c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.070 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.760-1.605-2.665-.300-5.466-1.332-5.466-5.930 0-1.310.465-2.380 1.235-3.220-.135-.303-.540-1.523.105-3.176 0 0 1.005-.322 3.300 1.230.960-.267 1.980-.399 3-.405 1.020.006 2.040.138 3 .405 2.280-1.552 3.285-1.230 3.285-1.230.645 1.653.240 2.873.120 3.176.765.840 1.230 1.910 1.230 3.220 0 4.610-2.805 5.625-5.475 5.920.420.360.810 1.096.810 2.220 0 1.606-.015 2.896-.015 3.286 0 .315.210.690.825.570C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
                  </svg>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                  GitHub
                </div>
                <div className="grow" />
                <div className="items-center flex gap-1.5">
                  <div className="rounded-[3px] shrink-0 bg-success size-1.5" />
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                    Live
                  </div>
                </div>
              </div>
              <div className="items-center flex h-7 gap-3 shrink-0">
                <div className="grow whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  Charlie merged #1184
                </div>
                <div className="shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  10:42
                </div>
              </div>
            </div>
            <div className="flex flex-col p-4 rounded-lg gap-4 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
              <div className="items-center flex gap-2.5">
                <div className="items-center flex shrink-0 justify-center rounded-md [background-color:var(--color-chip)] size-8">
                  <svg width="17" height="17" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" fill="var(--color-ink)" />
                  </svg>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                  Linear
                </div>
                <div className="grow" />
                <div className="items-center flex gap-1.5">
                  <div className="rounded-[3px] shrink-0 bg-success size-1.5" />
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                    Live
                  </div>
                </div>
              </div>
              <div className="items-center flex h-7 gap-3 shrink-0">
                <div className="grow whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  Dan moved ENG-418 to In progress
                </div>
                <div className="shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  10:20
                </div>
              </div>
            </div>
            <div className="flex flex-col p-4 rounded-lg gap-4 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
              <div className="items-center flex gap-2.5">
                <div className="items-center flex shrink-0 justify-center rounded-md [background-color:var(--color-chip)] size-8">
                  <svg width="15" height="15" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="m12 1.608 12 20.784H0Z" fill="var(--color-ink)" />
                  </svg>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                  Vercel
                </div>
                <div className="grow" />
                <div className="items-center flex gap-1.5">
                  <div className="rounded-[3px] shrink-0 bg-success size-1.5" />
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                    Live
                  </div>
                </div>
              </div>
              <div className="items-center flex h-7 gap-3 shrink-0">
                <div className="grow whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  Deployed api to production
                </div>
                <div className="shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  10:51
                </div>
              </div>
            </div>
            <div className="flex flex-col p-4 rounded-lg gap-4 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
              <div className="items-center flex gap-2.5">
                <div className="shrink-0 rounded-md bg-cover bg-position-[50%] size-8" style={{ backgroundImage: 'url(https://app.paper.design/file-assets/01M8Z6DZS7FB74MRE855AEDH5M/2RSQZ5PB11Y9QP15B6CFA8JPPQ.png)' }} />
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                  Capy
                </div>
                <div className="grow" />
                <div className="items-center flex gap-1.5">
                  <div className="rounded-[3px] shrink-0 bg-success size-1.5" />
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                    Live
                  </div>
                </div>
              </div>
              <div className="items-center flex h-7 gap-3 shrink-0">
                <div className="grow whitespace-pre font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  Finished a session on ENG-398
                </div>
                <div className="shrink-0 font-['Geist_Mono',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
                  14:30
                </div>
              </div>
            </div>
            <div className="flex flex-col p-4 rounded-lg gap-4 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
              <div className="items-center flex gap-2.5">
                <div className="items-center flex shrink-0 justify-center rounded-md [background-color:var(--color-chip)] size-8">
                  <svg width="17" height="17" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M6.5 3.5a2.5 2.5 0 1 1 3.9 2.1L8 9.6M3.6 8.6a2.5 2.5 0 1 0 2.2 4.4H10.5M12.4 13.2a2.5 2.5 0 1 0-1.7-4.6L8.3 4.7" fill="none" stroke="var(--color-ink)" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                  Support desk
                </div>
                <div className="grow" />
                <div className="items-center flex gap-1.5">
                  <div className="rounded-[3px] shrink-0 [box-shadow:var(--color-ink-subtle)_0px_0px_0px_1.5px_inset] size-1.5" />
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                    Waiting
                  </div>
                </div>
              </div>
              <div className="items-center flex h-7 gap-3 shrink-0">
                <div className="grow whitespace-pre font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                  No events yet
                </div>
              </div>
            </div>
          </div>
          <div className="items-center flex shrink-0 h-9 mt-7 px-2 gap-3">
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
              Available
            </div>
          </div>
          <div className="grid grid-cols-[repeat(3,minmax(0px,1fr))] pt-1 gap-3">
            <div className="items-center flex pr-3.5 pl-4 rounded-lg gap-2.5 py-3.5 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
              <div className="items-center flex shrink-0 justify-center rounded-md [background-color:var(--color-chip)] size-8">
                <svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                  <path d="M13.91 2.505c-.873-1.448-2.972-1.448-3.844 0L6.904 7.92a15.478 15.478 0 0 1 8.53 12.811h-2.221A13.301 13.301 0 0 0 5.784 9.814l-2.926 5.06a7.65 7.65 0 0 1 4.435 5.848H2.194a.365.365 0 0 1-.298-.534l1.413-2.402a5.16 5.16 0 0 0-1.614-.913L.296 19.275a2.182 2.182 0 0 0 .812 2.999 2.24 2.240 0 0 0 1.086.288h6.983a9.322 9.322 0 0 0-3.845-8.318l1.11-1.922a11.47 11.47 0 0 1 4.95 10.24h5.915a17.242 17.242 0 0 0-7.885-15.280l2.244-3.845a.37.37 0 0 1 .504-.13c.255.14 9.75 16.708 9.928 16.9a.365.365 0 0 1-.327.543h-2.287c.029.612.029 1.223 0 1.831h2.297a2.206 2.206 0 0 0 1.922-3.310z" fill="var(--color-ink)" />
                </svg>
              </div>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                Sentry
              </div>
              <div className="grow" />
              <div className="items-center flex h-7 px-2.5 rounded-md [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Connect
                </div>
              </div>
            </div>
            <div className="items-center flex pr-3.5 pl-4 rounded-lg gap-2.5 py-3.5 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
              <div className="items-center flex shrink-0 justify-center rounded-md [background-color:var(--color-chip)] size-8">
                <svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                  <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.440l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.060c-.56-.747-.793-1.306-.793-1.960V2.667c0-.839.374-1.540 1.447-1.632z" fill="var(--color-ink)" />
                </svg>
              </div>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                Notion
              </div>
              <div className="grow" />
              <div className="items-center flex h-7 px-2.5 rounded-md [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Connect
                </div>
              </div>
            </div>
            <div className="items-center flex pr-3.5 pl-4 rounded-lg gap-2.5 py-3.5 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
              <div className="items-center flex shrink-0 justify-center rounded-md [background-color:var(--color-chip)] size-8">
                <svg width="15" height="15" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                  <path d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.760 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.990-2.109l-.9 5.555C5.175 22.990 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z" fill="var(--color-ink)" />
                </svg>
              </div>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                Stripe
              </div>
              <div className="grow" />
              <div className="items-center flex h-7 px-2.5 rounded-md [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Connect
                </div>
              </div>
            </div>
            <div className="items-center flex pr-3.5 pl-4 rounded-lg gap-2.5 py-3.5 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
              <div className="items-center flex shrink-0 justify-center rounded-md [background-color:var(--color-chip)] size-8">
                <svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                  <path d="M21 0H3C1.343 0 0 1.343 0 3v18c0 1.658 1.343 3 3 3h18c1.658 0 3-1.342 3-3V3c0-1.657-1.342-3-3-3zm-5.801 4.399c0-.44.36-.8.802-.8.44 0 .8.36.8.8v10.688c0 .442-.36.801-.8.801-.443 0-.802-.359-.802-.801V4.399zM11.2 3.994c0-.44.357-.799.8-.799s.8.359.8.799v11.602c0 .44-.357.8-.8.8s-.8-.36-.8-.8V3.994zm-4 .405c0-.44.359-.8.799-.8.443 0 .802.36.802.8v10.688c0 .442-.36.801-.802.801-.44 0-.799-.359-.799-.801V4.399zM3.199 6c0-.442.36-.8.802-.8.44 0 .799.358.799.8v7.195c0 .441-.359.8-.799.8-.443 0-.802-.36-.802-.8V6zM20.52 18.202c-.123.105-3.086 2.593-8.52 2.593-5.433 0-8.397-2.486-8.521-2.593-.335-.288-.375-.792-.086-1.128.285-.334.79-.375 1.125-.09.047.041 2.693 2.211 7.481 2.211 4.848 0 7.456-2.186 7.479-2.207.334-.289.839-.25 1.128.086.289.336.25.84-.086 1.128zm.281-5.007c0 .441-.36.8-.801.8-.441 0-.801-.36-.801-.8V6c0-.442.361-.8.801-.8.441 0 .801.357.801.8v7.195z" fill="var(--color-ink)" />
                </svg>
              </div>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                Intercom
              </div>
              <div className="grow" />
              <div className="items-center flex h-7 px-2.5 rounded-md [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Connect
                </div>
              </div>
            </div>
            <div className="items-center flex pr-3.5 pl-4 rounded-lg gap-2.5 py-3.5 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
              <div className="items-center flex shrink-0 justify-center rounded-md [background-color:var(--color-chip)] size-8">
                <svg width="15" height="15" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                  <path d="M16.965 1.18C15.085.164 13.769 0 10.683 0H3.73v14.55h6.926c2.743 0 4.8-.164 6.61-1.37 1.975-1.303 3.004-3.484 3.004-6.007 0-2.716-1.262-4.896-3.305-5.994zm-5.5 10.326h-4.21V3.113l3.977-.027c3.62-.028 5.43 1.234 5.43 4.128 0 3.113-2.248 4.292-5.197 4.292zM3.73 17.61h3.525V24H3.73Z" fill="var(--color-ink)" />
                </svg>
              </div>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                PagerDuty
              </div>
              <div className="grow" />
              <div className="items-center flex h-7 px-2.5 rounded-md [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Connect
                </div>
              </div>
            </div>
            <div className="items-center flex pr-3.5 pl-4 rounded-lg gap-2.5 py-3.5 [box-shadow:var(--color-border)_0px_0px_0px_1px_inset]">
              <div className="items-center flex shrink-0 justify-center rounded-md [background-color:var(--color-chip)] size-8">
                <svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                  <path d="M12.914 2.904V16.29L24 2.905H12.914zM0 2.906C0 5.966 2.483 8.45 5.543 8.45s5.542-2.484 5.543-5.544H0zm11.086 4.807L0 21.096h11.086V7.713zm7.37 7.84c-3.063 0-5.542 2.48-5.542 5.543H24c0-3.06-2.48-5.543-5.543-5.543z" fill="var(--color-ink)" />
                </svg>
              </div>
              <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                Zendesk
              </div>
              <div className="grow" />
              <div className="items-center flex h-7 px-2.5 rounded-md [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Connect
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
