import { Link, useLocation } from 'react-router-dom';

const tabs = [
  {
    to: '/',
    label: 'Accueil',
    tour: 'nav-home',
    match: (path: string) => path === '/',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z" />
      </svg>
    ),
  },
  {
    to: '/applications',
    label: 'Suivi',
    tour: 'nav-applications',
    match: (path: string) => path.startsWith('/applications'),
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7h16M4 12h10M4 17h7" />
      </svg>
    ),
  },
  {
    to: '/offres',
    label: 'Offres',
    tour: 'nav-offers',
    match: (path: string) => path.startsWith('/offres'),
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.5V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h8" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 19l2 2 4-4" />
      </svg>
    ),
  },
  {
    to: '/calendar',
    label: 'Agenda',
    tour: 'nav-calendar',
    match: (path: string) => path.startsWith('/calendar'),
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 3v3m8-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />
      </svg>
    ),
  },
  {
    to: '/preparer',
    label: 'Préparer',
    tour: 'nav-preparer',
    match: (path: string) => path.startsWith('/preparer'),
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
      </svg>
    ),
  },
];

export default function MobileBottomNav() {
  const location = useLocation();

  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-gray-200 bg-white/95 shadow-[0_-4px_16px_rgb(0_0_0/0.04)] backdrop-blur-md pb-[env(safe-area-inset-bottom,0px)]"
      aria-label="Navigation mobile"
    >
      <ul className="grid grid-cols-5 max-w-lg mx-auto">
        {tabs.map(({ to, label, match, icon, tour }) => {
          const active = match(location.pathname);
          return (
            <li key={to} className="min-w-0">
              <Link
                to={to}
                data-tour={tour}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[56px] px-0.5 py-1 text-[11px] font-semibold leading-none ${
                  active ? 'text-primary-700' : 'text-gray-500 active:text-gray-800'
                }`}
              >
                <span
                  className={`flex h-8 w-full max-w-[3.25rem] items-center justify-center rounded-full ${
                    active ? 'bg-primary-100 text-primary-700' : ''
                  }`}
                >
                  {icon}
                </span>
                <span className="max-w-full truncate">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
