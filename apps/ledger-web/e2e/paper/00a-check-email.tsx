export default function Board() {
  return (
    <div className="[font-synthesis:none] wrap-anywhere flex overflow-clip flex-col bg-primary-foreground antialiased text-xs/4">
      <div className="flex flex-col items-center w-360 h-225 px-6 shrink-0 bg-background">
        <div className="flex items-center justify-center grow basis-[0%] pb-10">
          <div className="flex flex-col items-start w-95 gap-7 shrink-0">
            <div className="flex items-center justify-center shrink-0 rounded-lg [box-shadow:#FFFFFF24_0px_0px_0px_0.5px,#00000066_0px_1px_2px] [background-color:var(--color-raised)] size-10">
              <svg width="20" height="20" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M224,48H32a8,8,0,0,0-8,8V192a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A8,8,0,0,0,224,48ZM203.43,64,128,133.15,52.57,64ZM216,192H40V74.19l82.59,75.71a8,8,0,0,0,10.82,0L216,74.19V192Z" fill="var(--color-ink)" />
              </svg>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="tracking-[-0.01em] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-page/7">
                Check your email
              </div>
              <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                Sign-in link sent to charlie@autumn.dev
              </div>
            </div>
            <div className="flex flex-col [width:100%] gap-3">
              <div className="flex items-center justify-center h-9 rounded-md gap-2 shrink-0 [box-shadow:var(--color-line-strong)_0px_0px_0px_1px_inset]">
                <svg width="16" height="12" viewBox="52 42 88 66" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: '0', display: 'inline-block' }}>
                  <path d="M58 108h14V74L52 59v43c0 3.32 2.69 6 6 6" fill="#4285F4" />
                  <path d="M120 108h14c3.32 0 6-2.69 6-6V59l-20 15" fill="#34A853" />
                  <path d="M120 48v26l20-15v-8c0-7.42-8.47-11.65-14.4-7.2" fill="#FBBC04" />
                  <path d="M72 74V48l24 18 24-18v26L96 92" fill="#EA4335" />
                  <path d="M52 51v8l20 15V48l-5.6-4.2c-5.94-4.45-14.4-.22-14.4 7.2" fill="#C5221F" />
                </svg>
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-ink text-sm/5">
                  Open Gmail
                </div>
              </div>
              <div className="flex items-center justify-between h-7 shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                  Use a different email
                </div>
                <div className="font-['Inter',system-ui,sans-serif] font-features-['tnum'] [color:var(--color-ink-faint)] text-label/4.5">
                  Resend in 0:42
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="flex items-center pb-6 gap-5">
          <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
            Privacy
          </div>
          <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
            Terms
          </div>
        </div>
      </div>
    </div>
  );
}
