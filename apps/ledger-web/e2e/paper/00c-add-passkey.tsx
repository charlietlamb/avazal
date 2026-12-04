export default function Board() {
  return (
    <div className="[font-synthesis:none] wrap-anywhere flex overflow-clip flex-col bg-primary-foreground antialiased text-xs/4">
      <div className="flex flex-col items-center w-360 h-225 px-6 shrink-0 bg-background">
        <div className="flex items-center justify-center grow basis-[0%] pb-10">
          <div className="flex flex-col items-start w-95 gap-7 shrink-0">
            <div className="flex items-center justify-center shrink-0 rounded-lg [box-shadow:#FFFFFF24_0px_0px_0px_0.5px,#00000066_0px_1px_2px] [background-color:var(--color-raised)] size-10">
              <svg width="22" height="22" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" style={{ display: 'inline-block', flexShrink: 0 }}>
                <path d="M184,128a246.64,246.64,0,0,1-18.54,94.24,8,8,0,0,1-7.4,5,8.19,8.19,0,0,1-3-.6,8,8,0,0,1-4.36-10.45A230.67,230.67,0,0,0,168,128a8,8,0,0,1,16,0ZM128,88a40.06,40.06,0,0,1,29.81,13.33,8,8,0,1,0,11.92-10.67A56,56,0,0,0,72,128a136.06,136.06,0,0,1-17,65.85,8,8,0,1,0,14,7.76A152.14,152.14,0,0,0,88,128,40,40,0,0,1,128,88Zm0-64a103.75,103.75,0,0,0-34.67,5.92A8,8,0,0,0,98.67,45,88.05,88.05,0,0,1,216,128a281.31,281.31,0,0,1-6.94,62.23,8,8,0,0,0,6,9.57,7.77,7.77,0,0,0,1.78.2,8,8,0,0,0,7.8-6.23A298.11,298.11,0,0,0,232,128,104.11,104.11,0,0,0,128,24ZM69.34,62.42A8,8,0,1,0,58.67,50.49,104.16,104.16,0,0,0,24,128a87.29,87.29,0,0,1-8,36.66,8,8,0,0,0,14.54,6.68A103.17,103.17,0,0,0,40,128,88.13,88.13,0,0,1,69.34,62.42Zm44.58,138.32a8,8,0,0,0-10.61,3.930c-1.92,4.2-4,8.39-6.29,12.44A8,8,0,0,0,100.14,228a7.88,7.88,0,0,0,3.87,1,8,8,0,0,0,7-4.12c2.44-4.41,4.74-9,6.84-13.52A8,8,0,0,0,113.92,200.74ZM128,120a8,8,0,0,0-8,8,185.07,185.07,0,0,1-5.79,46,8,8,0,0,0,5.75,9.74,8.12,8.12,0,0,0,2,.25,8,8,0,0,0,7.74-6,200.68,200.68,0,0,0,6.3-50A8,8,0,0,0,128,120Z" fill="var(--color-ink)" />
              </svg>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="tracking-[-0.01em] font-['Inter',system-ui,sans-serif] font-[500] text-ink text-page/7">
                Add a passkey
              </div>
              <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
                Sign in with Touch ID next time.
              </div>
            </div>
            <div className="flex flex-col [width:100%] gap-3">
              <div className="flex items-center justify-center h-9 rounded-md gap-2 shrink-0 bg-brand">
                <div className="font-['Inter',system-ui,sans-serif] font-[500] text-primary-foreground text-sm/5">
                  Add passkey
                </div>
              </div>
              <div className="flex items-center justify-center h-9 rounded-md shrink-0">
                <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-sm/5">
                  Not now
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-center pb-6 gap-2.5">
          <div className="flex items-center gap-1">
            <div className="font-['Inter',system-ui,sans-serif] [color:var(--color-ink-faint)] text-xs/4">
              Signed in as charlie@autumn.dev ·
            </div>
            <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-xs/4">
              Sign out
            </div>
          </div>
          <div className="flex items-center gap-5">
            <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
              Privacy
            </div>
            <div className="font-['Inter',system-ui,sans-serif] text-ink-muted text-label/4.5">
              Terms
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
