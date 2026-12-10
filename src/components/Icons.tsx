/** SVG-Icons aus dem Designentwurf (Main.dc.html). */
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

const base = (size: number, rest: SVGProps<SVGSVGElement>) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...rest,
});

export const IconPlay = ({ size = 20, ...r }: P) => (
  <svg {...base(size, r)} stroke="none">
    <path d="M7 4.8v14.4a1 1 0 0 0 1.5.86l12-7.2a1 1 0 0 0 0-1.72l-12-7.2A1 1 0 0 0 7 4.8z" fill="currentColor" />
  </svg>
);
export const IconCards = ({ size = 20, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <rect x="3" y="7" width="13" height="14" rx="3" />
    <path d="M8 7V6a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-2" />
  </svg>
);
export const IconSliders = ({ size = 20, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <path d="M4 7h9M18 7h2M4 17h3M12 17h8" />
    <circle cx="15.5" cy="7" r="2.5" />
    <circle cx="9.5" cy="17" r="2.5" />
  </svg>
);
export const IconOne = ({ size = 26, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <rect x="6" y="3.5" width="12" height="17" rx="2.5" />
    <path d="M9.5 9.5h5M9.5 13h3" />
  </svg>
);
export const IconWild = ({ size = 26, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <path d="M3 7h3.5l9 10H21M3 17h3.5l9-10H21M18 4l3 3-3 3M18 14l3 3-3 3" />
  </svg>
);
export const IconBest = ({ size = 26, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
  </svg>
);
export const IconLocal = ({ size = 26, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
    <path d="M11 18.5h2" />
  </svg>
);
export const IconOnline = ({ size = 26, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.5 16a5 5 0 0 1 7 0" />
    <circle cx="12" cy="19.5" r="1.2" fill="currentColor" />
  </svg>
);
export const IconCreate = ({ size = 26, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
    <path d="M12 8.5v7M8.5 12h7" />
  </svg>
);
export const IconJoin = ({ size = 26, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M4 12h11M11 8l4 4-4 4" />
  </svg>
);
export const IconCheck = ({ size = 14, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={3.2}>
    <path d="M5 12.5l4.5 4.5L19 7" />
  </svg>
);
export const IconChevronRight = ({ size = 18, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2.4}>
    <path d="M9 5l7 7-7 7" />
  </svg>
);
export const IconChevronLeft = ({ size = 22, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2.4}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
);
export const IconClose = ({ size = 20, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2.4}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const IconHome = ({ size = 20, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2.2}>
    <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />
  </svg>
);
export const IconLeave = ({ size = 20, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2.2}>
    <path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M20 12H9M16 8l4 4-4 4" />
  </svg>
);
export const IconCopy = ({ size = 18, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <rect x="8" y="8" width="12" height="12" rx="3" />
    <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
  </svg>
);
export const IconShare = ({ size = 18, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <path d="M12 3v12M8 7l4-4 4 4M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
  </svg>
);
export const IconDelete = ({ size = 26, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={1.8}>
    <path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z" />
    <path d="M12 9.5l5 5M17 9.5l-5 5" />
  </svg>
);
export const IconMinus = ({ size = 14, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={3.2}>
    <path d="M6 12h12" />
  </svg>
);
export const IconPlus = ({ size = 14, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={3.2}>
    <path d="M12 6v12M6 12h12" />
  </svg>
);
export const IconTrophy = ({ size = 28, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
    <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4" />
  </svg>
);
export const IconSearch = ({ size = 18, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2.2}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </svg>
);
export const IconX = ({ size = 12, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={3.4}>
    <path d="M7 7l10 10M17 7L7 17" />
  </svg>
);
export const IconTrash = ({ size = 18, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2.2}>
    <path d="M4.5 7h15M10 7V4.5h4V7M6.5 7l1 13h9l1-13" />
  </svg>
);
export const IconSound = ({ size = 18, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <path d="M4 10v4h4l5 4V6L8 10z" />
    <path d="M16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" />
  </svg>
);
export const IconHaptic = ({ size = 18, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2}>
    <rect x="8" y="4" width="8" height="16" rx="2" />
    <path d="M4.5 9v6M19.5 9v6" />
  </svg>
);
export const IconReset = ({ size = 18, ...r }: P) => (
  <svg {...base(size, r)} strokeWidth={2.2}>
    <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" />
  </svg>
);

export const MODE_ICONS = { one: IconOne, wild: IconWild, best: IconBest } as const;
