import { Link } from 'react-router-dom';
import { useSupabaseAuth } from '../contexts/SupabaseAuthContext';

const linkClass =
  'flex min-h-[44px] items-center px-2 text-sm text-gray-500 hover:text-primary-600 transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 rounded sm:px-0';

export default function Footer() {
  const { user } = useSupabaseAuth();

  return (
    <footer
      className={`mt-auto w-full min-w-0 border-t border-gray-200 bg-white/80 backdrop-blur-sm ${
        user
          ? 'pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]'
          : 'pb-[max(1rem,env(safe-area-inset-bottom,0px))] lg:pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]'
      }`}
      role="contentinfo"
    >
      <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <p className="text-sm text-gray-500 text-center sm:text-left">
            © {new Date().getFullYear()} AlternanceTracker
          </p>
          <nav className="flex w-full flex-col items-center sm:w-auto sm:flex-row sm:gap-x-6" aria-label="Informations légales">
            <Link to="/politique-confidentialite" className={`${linkClass} justify-center text-center`}>
              Politique de confidentialité
            </Link>
            <Link to="/cgu" className={`${linkClass} justify-center text-center`}>
              Conditions générales d&apos;utilisation
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
