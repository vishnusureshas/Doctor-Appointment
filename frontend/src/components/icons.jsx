const ICONS = {
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  mapPin: (
    <>
      <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M8 3v4M16 3v4M3 10h18" />
    </>
  ),
  video: (
    <>
      <rect x="3" y="6" width="12" height="12" rx="3" />
      <path d="m15 10 5-3v10l-5-3" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 5 6v5c0 4.5 3 7.5 7 10 4-2.5 7-5.5 7-10V6l-7-3Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  star: (
    <path
      d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.7l5.9-.9L12 3.5Z"
      fill="currentColor"
      stroke="none"
    />
  ),
  check: <path d="m5 12 4 4L19 6" />,
  arrowRight: (
    <>
      <path d="M4 12h16" />
      <path d="m14 6 6 6-6 6" />
    </>
  ),
  arrowLeft: (
    <>
      <path d="M20 12H4" />
      <path d="m10 18-6-6 6-6" />
    </>
  ),
  stethoscope: (
    <>
      <path d="M6 3v5a4 4 0 0 0 8 0V3" />
      <path d="M10 12v3a5 5 0 0 0 10 0v-3" />
      <circle cx="20" cy="10" r="2" />
    </>
  ),
  heart: <path d="M20.8 5.7a5.5 5.5 0 0 0-7.8 0L12 6.7l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 22l7.8-7.5 1-1a5.5 5.5 0 0 0 0-7.8Z" />,
  brain: (
    <>
      <path d="M9.5 4.5a3 3 0 0 0-5 2.2A3 3 0 0 0 3 12a3 3 0 0 0 3 3.5A3 3 0 0 0 9.5 19a3 3 0 0 0 5 0 3 3 0 0 0 3.5-3.5A3 3 0 0 0 21 12a3 3 0 0 0-1.5-5.3 3 3 0 0 0-5-2.2 3 3 0 0 0-5 0Z" />
      <path d="M12 5v14M9.5 9.5c1.5 0 2.5 1 2.5 2.5M14.5 14.5c-1.5 0-2.5-1-2.5-2.5" />
    </>
  ),
  baby: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M9 11h.01M15 11h.01M9 16c1.5 1 4.5 1 6 0" />
      <path d="M9 4c.5-1.5 2-2 3-2s2.5.5 3 2" />
    </>
  ),
  bone: (
    <>
      <path d="M8.5 8.5 4 13a3 3 0 1 0 2.5 2.5l4.5-4.5" />
      <path d="m15.5 15.5 4.5-4.5a3 3 0 1 0-2.5-2.5L13 13" />
      <path d="m8.5 15.5-4.5 4.5M15.5 8.5 20 4" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="m3 3 18 18" />
      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
      <path d="M9.9 5.2A9.7 9.7 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-3.3 4.1" />
      <path d="M6.3 6.6A17 17 0 0 0 2.5 12S6 19 12 19a9.7 9.7 0 0 0 3.3-.6" />
    </>
  ),
  tooth: <path d="M12 4c-2.5 0-3-1.5-5-1.5S3.5 4 3.5 8c0 4 1.5 4.5 2.5 9.5.6 3 2.5 3 3-.5.5-3 1-4.5 3-4.5s2.5 1.5 3 4.5c.5 3.5 2.4 3.5 3 .5 1-5 2.5-5.5 2.5-9.5 0-4-1.5-5.5-3.5-5.5S14.5 4 12 4Z" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  sparkles: (
    <>
      <path d="m12 3 1.2 3.8L17 8l-3.8 1.2L12 13l-1.2-3.8L7 8l3.8-1.2L12 3Z" />
      <path d="m19 14 .7 2.3L22 17l-2.3.7L19 20l-.7-2.3L16 17l2.3-.7L19 14Z" />
      <path d="m5 14 .7 2.3L8 17l-2.3.7L5 20l-.7-2.3L2 17l2.3-.7L5 14Z" />
    </>
  ),
  phone: <path d="M7 3h3l1.5 5-2 1.5a15 15 0 0 0 5 5L16 12.5 21 14v3a2 2 0 0 1-2 2A16 16 0 0 1 5 5a2 2 0 0 1 2-2Z" />,
  lock: (
    <>
      <rect x="4" y="10" width="16" height="11" rx="3" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      <path d="M12 14v3" />
    </>
  ),
  file: (
    <>
      <path d="M6 3h8l4 4v14H6V3Z" />
      <path d="M14 3v5h5M9 13h6M9 17h6" />
    </>
  ),
  chevronRight: <path d="m9 5 7 7-7 7" />,
  chevronDown: <path d="m5 9 7 7 7-7" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z" />
    </>
  ),
  chat: <path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z" />,
  creditCard: (
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="3" />
      <path d="M2.5 10h19M6 15h4" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  building: (
    <>
      <path d="M4 21V4h10v17M14 9h6v12M8 8h2M8 12h2M8 16h2M17 13h.01M17 17h.01" />
      <path d="M2 21h20" />
    </>
  ),
};

export default function Icon({ name, className = 'h-5 w-5', ...rest }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      {ICONS[name] ?? ICONS.sparkles}
    </svg>
  );
}
