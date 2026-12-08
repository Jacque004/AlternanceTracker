import { NavLink, Outlet } from 'react-router-dom';

const tabs = [
  { to: '/preparer/cv', label: 'Mon CV', shortLabel: 'CV', tour: 'preparer-cv' },
  { to: '/preparer/lettres', label: 'Lettres', shortLabel: 'Lettres', tour: 'preparer-lettres' },
  { to: '/preparer/analyser-offre', label: 'Analyser une offre', shortLabel: 'Analyser', tour: 'preparer-analyser' },
  { to: '/preparer/conseils', label: 'Conseils', shortLabel: 'Conseils', tour: 'preparer-conseils' },
];

export default function PreparerLayout() {
  return (
    <div className="max-w-5xl mx-auto stack-page page-shell min-w-0">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
          Préparer ma candidature
        </h1>
        <p className="mt-1.5 text-sm sm:text-base text-gray-600">
          CV, lettres de motivation, analyse d’offre et conseils pour mettre toutes les chances de votre côté.
        </p>
      </div>

      <nav
        className="sticky top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-20 w-full min-w-0 max-w-full rounded-xl bg-white/95 backdrop-blur-md p-1 shadow-card border border-gray-200/80 sm:top-[calc(4rem+env(safe-area-inset-top,0px))] sm:p-1.5"
        aria-label="Sections Préparer"
      >
        <ul className="grid grid-cols-2 gap-1 sm:flex sm:w-full">
          {tabs.map(({ to, label, shortLabel, tour }) => (
            <li key={to} className="min-w-0 sm:flex-1">
              <NavLink
                to={to}
                data-tour={tour}
                end={false}
                className={({ isActive }) =>
                  `flex w-full items-center justify-center text-center px-2 py-2.5 min-h-[44px] text-sm font-medium rounded-lg transition-all duration-200 sm:px-4 sm:py-3 ${
                    isActive
                      ? 'bg-primary-600 text-white shadow-sm'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                  }`
                }
              >
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{shortLabel}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <Outlet />
    </div>
  );
}
