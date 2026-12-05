export default function Board() {
  return (
    <div className="[font-synthesis:none] wrap-anywhere flex overflow-clip w-360 h-225 pr-2 py-2 bg-background antialiased text-xs/4">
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
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <circle cx="5.4" cy="10.6" r="2.6" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" />
              <path d="M7.3 8.7 13 3M11.2 4.8l1.6 1.6M9.6 6.4l1.3 1.3" fill="none" stroke="var(--color-icon)" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-body text-label/4.5">
              API keys
            </div>
          </div>
          <div className="flex items-center h-7.5 shrink-0 px-2 rounded-[7px] gap-2.5 [background-color:var(--color-selected)]">
            <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
              <ellipse cx="8" cy="4" rx="5" ry="1.8" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" />
              <path d="M3 4v8c0 1 2.2 1.8 5 1.8s5-.8 5-1.8V4M3 8c0 1 2.2 1.8 5 1.8s5-.8 5-1.8" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" />
            </svg>
            <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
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
            Data
          </div>
        </div>
        <div className="flex justify-center min-h-0 grow basis-[0%] pt-10">
          <div className="flex flex-col w-160 shrink-0 gap-8">
            <div className="flex flex-col">
              <div className="flex items-center h-8 shrink-0">
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                  Events, last 30 days
                </div>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] font-features-['tnum'] text-ink-muted text-xs/4">
                  30,670
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center w-5 shrink-0">
                  <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" fill="#E01E5A" />
                    <path d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" fill="#36C5F0" />
                    <path d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" fill="#2EB67D" />
                    <path d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" fill="#ECB22E" />
                  </svg>
                </div>
                <div className="w-35 shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Slack
                </div>
                <div className="flex h-1.5 grow basis-[0%] rounded-[3px] overflow-clip bg-alpha-4">
                  <div className="[width:100%] h-1.5 rounded-[3px] bg-ink-muted" />
                </div>
                <div className="w-16 shrink-0 text-right font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-body text-label/4.5">
                  18,420
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center w-5 shrink-0">
                  <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.040-.015-2.040-3.338.724-4.042-1.610-4.042-1.610C4.422 18.070 3.633 17.700 3.633 17.700c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.070 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.760-1.605-2.665-.3-5.466-1.332-5.466-5.930 0-1.310.465-2.380 1.235-3.220-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.300 1.230.96-.267 1.980-.399 3-.405 1.020.006 2.040.138 3 .405 2.280-1.552 3.285-1.230 3.285-1.230.645 1.653.24 2.873.12 3.176.765.84 1.230 1.910 1.230 3.220 0 4.610-2.805 5.625-5.475 5.920.42.36.81 1.096.81 2.220 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" fill="var(--color-ink)" />
                  </svg>
                </div>
                <div className="w-35 shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  GitHub
                </div>
                <div className="flex h-1.5 grow basis-[0%] rounded-[3px] overflow-clip bg-alpha-4">
                  <div className="w-[round(29%,1px)] h-1.5 rounded-[3px] bg-ink-muted" />
                </div>
                <div className="w-16 shrink-0 text-right font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-body text-label/4.5">
                  5,310
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center w-5 shrink-0">
                  <svg width="14" height="14" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.020 12.020 0 0 1-9.824-9.824Z" fill="var(--color-ink)" />
                  </svg>
                </div>
                <div className="w-35 shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Linear
                </div>
                <div className="flex h-1.5 grow basis-[0%] rounded-[3px] overflow-clip bg-alpha-4">
                  <div className="w-[round(17%,1px)] h-1.5 rounded-[3px] bg-ink-muted" />
                </div>
                <div className="w-16 shrink-0 text-right font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-body text-label/4.5">
                  3,180
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center w-5 shrink-0">
                  <div className="rounded-xs shrink-0 bg-size-[100%_100%] bg-position-[50%] bg-no-repeat size-4" style={{ backgroundImage: 'url(https://app.paper.design/file-assets/01M8Z6DZS7FB74MRE855AEDH5M/2RSQZ5PB11Y9QP15B6CFA8JPPQ.png)' }} />
                </div>
                <div className="w-35 shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Capy
                </div>
                <div className="flex h-1.5 grow basis-[0%] rounded-[3px] overflow-clip bg-alpha-4">
                  <div className="w-[round(14%,1px)] h-1.5 rounded-[3px] bg-ink-muted" />
                </div>
                <div className="w-16 shrink-0 text-right font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-body text-label/4.5">
                  2,640
                </div>
              </div>
              <div className="flex items-center h-11 shrink-0 gap-2.5">
                <div className="flex items-center justify-center w-5 shrink-0">
                  <svg width="13" height="13" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                    <path d="m12 1.608 12 20.784H0Z" fill="var(--color-ink)" />
                  </svg>
                </div>
                <div className="w-35 shrink-0 font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Vercel
                </div>
                <div className="flex h-1.5 grow basis-[0%] rounded-[3px] overflow-clip bg-alpha-4">
                  <div className="w-[round(6%,1px)] h-1.5 rounded-[3px] bg-ink-muted" />
                </div>
                <div className="w-16 shrink-0 text-right font-['Inter',system-ui,sans-serif] font-features-['tnum'] text-ink-body text-label/4.5">
                  1,120
                </div>
              </div>
            </div>
            <div className="flex flex-col">
              <div className="flex items-center h-8 shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink-muted text-xs/4">
                  Forget data
                </div>
              </div>
              <div className="flex items-center h-12 shrink-0 gap-2">
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Person
                </div>
                <div className="flex items-center w-45 h-7 shrink-0 pr-2 pl-2.5 rounded-[7px] gap-1.5 [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                  <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                    Choose a person
                  </div>
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="flex items-center h-7 shrink-0 px-2.5 rounded-[7px] [box-shadow:color-mix(in_srgb,var(--color-destructive)_30%,transparent)_0px_0px_0px_1px_inset] bg-destructive/12">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-destructive text-label/4.5">
                    Forget
                  </div>
                </div>
              </div>
              <div className="flex items-center h-12 shrink-0 gap-2">
                <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-label/4.5">
                  Source
                </div>
                <div className="flex items-center w-45 h-7 shrink-0 pr-2 pl-2.5 rounded-[7px] gap-1.5 [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                  <div className="grow basis-[0%] font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-label/4.5">
                    Choose a source
                  </div>
                  <svg width="12" height="12" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="var(--color-icon)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="flex items-center h-7 shrink-0 px-2.5 rounded-[7px] [box-shadow:color-mix(in_srgb,var(--color-destructive)_30%,transparent)_0px_0px_0px_1px_inset] bg-destructive/12">
                  <div className="font-['Inter',system-ui,sans-serif] font-[500] text-destructive text-label/4.5">
                    Forget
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
