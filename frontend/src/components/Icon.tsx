const PATHS = {
  dashboard: 'M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z',
  editor: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  library: 'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9zM12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z',
  compare: 'M8 4v16M16 4v16M3 8h5M16 16h5M3 16l3-3M21 8l-3 3',
  projects: 'M3 6h6l2 2h10v11H3z',
  reports: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  members: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 5a3 3 0 010 6M18 14.5c1.8.8 3 2.7 3 5.5',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  check: 'M5 13l4 4L19 7',
  alert: 'M12 3l10 18H2zM12 10v5M12 17.5v.5',
  close: 'M6 6l12 12M18 6L6 18',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  flask: 'M9 3h6M10 3v6l-6 10a1.5 1.5 0 001.3 2h13.4a1.5 1.5 0 001.3-2L14 9V3M7 15h10',
  arrowLeft: 'M19 12H5M11 6l-6 6 6 6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  logout: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
  mail: 'M3 6h18v12H3zM3.5 7l8.5 6 8.5-6',
  lock: 'M5 11h14v10H5zM8 11V7.5a4 4 0 018 0V11M12 15v2',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20.5c0-4 3.4-6 7.5-6s7.5 2 7.5 6',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zM12 9a3 3 0 100 6 3 3 0 000-6z',
};

export type IconName = keyof typeof PATHS;

export default function Icon({ name, className = 'size-4' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
