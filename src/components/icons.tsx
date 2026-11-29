type P = { size?: number };
const base = (size = 22) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

export const IconBack = ({ size }: P) => (
  <svg {...base(size)}><path d="M15 6l-6 6 6 6" /></svg>
);
export const IconPanel = ({ size }: P) => (
  <svg {...base(size)}><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M7 15v-3M12 15V9M17 15v-5" /></svg>
);
export const IconScene = ({ size }: P) => (
  <svg {...base(size)}><path d="M3 19l6-9 4 6 3-4 5 7z" /><circle cx="17" cy="6" r="2" /></svg>
);
export const IconFlag = ({ size }: P) => (
  <svg {...base(size)}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>
);
export const IconClock = ({ size }: P) => (
  <svg {...base(size)}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
);
export const IconPip = ({ size }: P) => (
  <svg {...base(size)}><rect x="3" y="4" width="18" height="16" rx="2" /><rect x="12" y="12" width="7" height="6" rx="1" fill="currentColor" /></svg>
);
export const IconExpand = ({ size }: P) => (
  <svg {...base(size)}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
);
export const IconHeart = ({ size = 22 }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 21s-8-5.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.5-8 11-8 11z" />
  </svg>
);
export const IconLogo = ({ size = 40 }: P) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <circle cx="20" cy="20" r="17" stroke="var(--accent)" strokeWidth="3" />
    <path d="M20 8v12l8 5" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" />
  </svg>
);
export const IconHome = ({ size }: P) => (
  <svg {...base(size)}><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" /></svg>
);
export const IconBar = ({ size }: P) => (
  <svg {...base(size)}><rect x="2" y="9" width="20" height="6" rx="2" /></svg>
);
export const IconBox = ({ size }: P) => (
  <svg {...base(size)}><rect x="4" y="6" width="16" height="12" rx="2" /></svg>
);
export const IconPlus = ({ size }: P) => (
  <svg {...base(size)}><path d="M12 5v14M5 12h14" /></svg>
);
