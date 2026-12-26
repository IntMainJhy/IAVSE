const ink = '#1b1b1b';

function Spark({x, y}: {x: number; y: number}) {
  return <path transform={`translate(${x} ${y})`} fill={ink} stroke="none" d="M0-9Q1-1 8 0Q1 1 0 9Q-1 1-8 0Q-1-1 0-9Z" />;
}

function Layout() {
  return <>
    <g transform="rotate(-10 49 50)">
      <rect x="24" y="20" width="56" height="66" rx="6" fill={ink} />
      <rect x="21" y="16" width="56" height="66" rx="6" fill="white" />
      <path d="M21 28H77M28 22h.3m5 0h.3m5 0h.3" strokeWidth="2.2" />
      <rect x="28" y="35" width="42" height="17" rx="2" fill="#dafa53" />
      <path d="M28 52l13-11 9 7 6-4 10 8" />
      <circle cx="62" cy="40" r="2" fill={ink} stroke="none" />
      <path d="M29 59h18" strokeWidth="3" />
      <path d="M29 66h29M29 72h18" />
    </g>
    <path fill="#dafa53" d="M75 45l6 6 9-2 2 9 8 4-4 8 3 8-9 3-3 9-8-3-7 5-5-8-9-1 1-9-6-6 7-6v-9l9-1Z" />
    <path fill={ink} d="M76 57l4 7 8 1-6 6 1 8-7-4-7 4 2-9-6-5 8-1Z" />
    <Spark x={90} y={20} />
  </>;
}

function Player() {
  return <>
    <g transform="rotate(8 50 46)">
      <rect x="17" y="22" width="72" height="55" rx="7" fill={ink} />
      <rect x="14" y="18" width="72" height="55" rx="7" fill="white" />
      <path d="M14 57V25a7 7 0 0 1 7-7h58a7 7 0 0 1 7 7v32Z" fill="#b49bff" />
      <circle cx="49" cy="38" r="13" fill="white" />
      <path d="M46 32l9 6-9 6Z" fill={ink} />
      <path d="M22 65h55" />
      <circle cx="39" cy="65" r="3.5" fill="#dafa53" />
    </g>
    <g transform="rotate(-7 78 67)">
      <path d="M66 49l35 19-15 4 10 16-9 5-10-17-9 10Z" fill={ink} />
      <path d="M63 46l35 19-15 4 10 16-9 5-10-17-9 10Z" fill="white" />
    </g>
    <Spark x={95} y={13} />
    <path d="M13 76l-6 3m13 2-3 6" />
  </>;
}

function Drawing() {
  return <>
    <path d="M20 32l34-20 34 20v38L54 90 20 70Z" fill={ink} />
    <path d="M20 32l33-19 33 19-33 19Z" fill="white" />
    <path d="M20 32l33 19v36L20 68Z" fill="#a4dcff" />
    <path d="M53 51l33-19v36L53 87Z" fill="#5b9fff" />
    <path d="M53 14v36L21 68m32-18 32 18" strokeDasharray="3 4" strokeWidth="1.2" />
    <path d="M10 28 50 5M9 23l4 8M44 3l4 8M92 32h13m-13 36h13m-7-40v44m-4-37 8-6m-8 42 8-6" strokeWidth="1.3" />
    <g fill="white">
      <circle cx="20" cy="32" r="3" />
      <circle cx="53" cy="51" r="3" />
      <circle cx="86" cy="32" r="3" />
      <circle cx="53" cy="87" r="3" />
    </g>
    <Spark x={86} y={13} />
    <path d="M10 79h9m-4.5-4.5v9" />
  </>;
}

function Palette() {
  return <>
    <rect x="26" y="17" width="32" height="71" rx="5" fill={ink} transform="rotate(64 39 75)" />
    {['#f87359', '#ffac47', '#ffdc60', 'white'].map((color, index) =>
      <g key={color} transform={`rotate(${64 - index * 26} 39 75)`}>
        <rect x="23" y="14" width="32" height="71" rx="5" fill={color} />
        {index < 3 && <path d="M23 35h32M23 52h32" />}
      </g>
    )}
    <g transform="rotate(-14 39 75)">
      <path d="M27 43l5-15 5 15m-8-5h6m6-4q8-4 8 3v6m0-6c-13 0-8 11 0 4" strokeWidth="2.3" />
      <path d="M29 52h20m-20 5h13" />
      <circle cx="39" cy="75" r="4" fill="#ffdc60" />
    </g>
    <Spark x={87} y={18} />
  </>;
}

export function ToolkitArtwork({kind}: {kind: string}) {
  const artwork = kind === 'layout' ? <Layout /> : kind === 'cursor' ? <Player /> :
    kind === 'drawing' ? <Drawing /> : kind === 'palette' ? <Palette /> : null;
  if (!artwork) return null;
  return <svg className="toolkit-artwork" aria-hidden="true" viewBox="0 0 112 100"
    fill="none" stroke={ink} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {artwork}
  </svg>;
}
