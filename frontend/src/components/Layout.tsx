import { useState, useEffect, useRef } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { useSupabaseAuth } from '../contexts/SupabaseAuthContext';
import PageTransition from './PageTransition';
import Footer from './Footer';
import OnboardingTour, {
  ONBOARDING_PREVIEW_EVENT,
  ONBOARDING_REPLAY_EVENT,
  beginOnboardingSession,
  isOnboardingSession,
  recordFirstConnection,
  rememberOnboardingSeen,
  shouldShowOnboarding,
  type OnboardingPreviewDetail,
} from './OnboardingTour';
import { loadOnboardingSteps } from '../services/onboardingService';
import type { OnboardingStepInput } from './onboardingContent';
import NotificationBell from './NotificationBell';
import HeaderUserBadge from './HeaderUserBadge';
import Logo from './Logo';
import MobileBottomNav from './MobileBottomNav';
import LegalAcceptance from './LegalAcceptance';
import { hasCurrentLegalAcceptance } from '../config/legal';
import { NotificationsProvider } from '../contexts/NotificationsContext';
import { useFocusTrap } from '../hooks/useFocusTrap';

const navItems = [
  { to: '/', label: 'Accueil', tour: 'nav-home', match: (path: string) => path === '/' },
  { to: '/applications', label: 'Candidatures', tour: 'nav-applications', match: (path: string) => path.startsWith('/applications') },
  { to: '/offres', label: 'Offres d’emploi', tour: 'nav-offers', match: (path: string) => path.startsWith('/offres') },
  { to: '/calendar', label: 'Calendrier', tour: 'nav-calendar', match: (path: string) => path.startsWith('/calendar') },
  { to: '/preparer', label: 'Préparer', tour: 'nav-preparer', match: (path: string) => path.startsWith('/preparer') },
  { to: '/a-propos', label: 'À propos', tour: '', match: (path: string) => path === '/a-propos' },
];

const Layout = () => {
  const { user, session } = useSupabaseAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingRun, setOnboardingRun] = useState(0);
  const [onboardingFromHome, setOnboardingFromHome] = useState(false);
  const [onboardingSteps, setOnboardingSteps] = useState<OnboardingStepInput[] | undefined>(undefined);
  const onboardingPreviewing = useRef(false);
  const userIdRef = useRef<string | null>(null);
  const onboardingRecordedFor = useRef<string | null>(null);
  const manualOnboardingRef = useRef(false);
  const mobileMenuPanelRef = useRef<HTMLDivElement>(null);
  const mobileNavToggleRef = useRef<HTMLButtonElement>(null);
  const skipMobileFocusRestoreRef = useRef(false);

  useFocusTrap(mobileMenuPanelRef, mobileNavToggleRef, mobileOpen, skipMobileFocusRestoreRef);

  const normalizedPath = location.pathname.replace(/\/+$/, '') || '/';
  const isMarketingHome = !session && normalizedPath === '/';
  const readingLegalDocs =
    normalizedPath === '/politique-confidentialite' || normalizedPath === '/cgu';
  const needsLegalAcceptance = Boolean(user && !hasCurrentLegalAcceptance(user));
  const blockApp = needsLegalAcceptance && !readingLegalDocs;
  const userId = user?.id != null ? String(user.id) : null;
  userIdRef.current = userId;

  const closeMobileNavFromAction = () => {
    skipMobileFocusRestoreRef.current = true;
    setMobileOpen(false);
  };

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  useEffect(() => {
    if (!user || !userId) {
      manualOnboardingRef.current = false;
      setShowOnboarding(false);
      return;
    }
    if (blockApp) return;

    if (manualOnboardingRef.current) {
      setShowOnboarding(true);
      return;
    }

    let show = false;
    try {
      show = shouldShowOnboarding({
        userId,
        onboardingCompletedAt: user.onboardingCompletedAt,
      });
    } catch {
      show = false;
    }

    if (!show) {
      setShowOnboarding(false);
      return;
    }

    const starting = !isOnboardingSession(userId);
    if (starting) {
      beginOnboardingSession(userId);
      rememberOnboardingSeen(userId);
    }
    setShowOnboarding(true);

    if (user.onboardingCompletedAt === null && onboardingRecordedFor.current !== userId) {
      onboardingRecordedFor.current = userId;
      void recordFirstConnection(userId).then((ok) => {
        if (!ok) onboardingRecordedFor.current = null;
      });
    }
  }, [user, userId, blockApp]);

  useEffect(() => {
    let cancelled = false;
    loadOnboardingSteps()
      .then((loaded) => {
        if (!cancelled && loaded && loaded.length > 0 && !onboardingPreviewing.current) {
          setOnboardingSteps(loaded);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const openManualTour = () => {
      manualOnboardingRef.current = true;
      const replayUserId = userIdRef.current;
      if (replayUserId) beginOnboardingSession(replayUserId);
      setOnboardingFromHome(true);
      setOnboardingRun((run) => run + 1);
      setShowOnboarding(true);
    };
    const onReplay = () => {
      openManualTour();
    };
    const onPreview = (event: Event) => {
      const detail = (event as CustomEvent<OnboardingPreviewDetail>).detail;
      if (!detail?.steps) return;
      onboardingPreviewing.current = true;
      setOnboardingSteps(detail.steps);
      openManualTour();
    };
    window.addEventListener(ONBOARDING_REPLAY_EVENT, onReplay);
    window.addEventListener(ONBOARDING_PREVIEW_EVENT, onPreview);
    return () => {
      window.removeEventListener(ONBOARDING_REPLAY_EVENT, onReplay);
      window.removeEventListener(ONBOARDING_PREVIEW_EVENT, onPreview);
    };
  }, []);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const linkClass = (isActive: boolean) =>
    `flex items-center px-3 py-3 rounded-md text-base font-medium min-h-[44px] ${
      isActive
        ? 'bg-primary-50 text-primary-700 border-l-4 border-primary-500'
        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900 border-l-4 border-transparent'
    }`;

  return (
    <NotificationsProvider>
    <div className="min-h-screen w-full min-w-0 flex flex-col bg-gradient-to-b from-gray-50 to-gray-100/80 overflow-x-hidden">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary-600 focus:text-white focus:rounded-lg focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
      >
        Aller au contenu principal
      </a>

      {!isMarketingHome && mobileOpen && (
        <button
          type="button"
          tabIndex={-1}
          className="fixed inset-0 z-[45] bg-black/40 backdrop-blur-[2px] lg:hidden"
          aria-label="Fermer le menu"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {!isMarketingHome && (
      <header className="sticky top-0 z-50 w-full min-w-0 bg-white/95 backdrop-blur-md border-b border-gray-200/80 shadow-sm pt-safe">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 w-full min-w-0 box-border">
          <div className="flex items-center justify-between gap-2 min-w-0 w-full h-14 sm:h-16">
            <Link
              to="/"
              aria-label="AlternanceTracker, accueil"
              className="shrink-0 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 rounded-lg min-h-[44px] flex items-center px-1"
            >
              <Logo markOnly className="h-9 w-9 sm:hidden" />
              <Logo className="hidden h-10 w-auto sm:block" />
            </Link>
              {user ? (
                <nav className="hidden lg:flex lg:gap-0.5 lg:flex-1 lg:justify-center lg:px-2 min-w-0" aria-label="Navigation principale">
                  {navItems.map(({ to, label, match, tour }) => {
                    const active = match(location.pathname);
                    return (
                      <Link
                        key={to}
                        to={to}
                        data-tour={tour || undefined}
                        aria-current={active ? 'page' : undefined}
                        className={`px-2.5 xl:px-3 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap transition-all duration-200 ${
                          active
                            ? 'bg-primary-100 text-primary-700'
                            : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                        }`}
                      >
                        {label}
                      </Link>
                    );
                  })}
                </nav>
              ) : null}

            {user ? (
              <div className="hidden lg:flex lg:items-center lg:gap-2 shrink-0">
                <NotificationBell />
                <HeaderUserBadge user={user} />
              </div>
            ) : (
              <div className="hidden lg:flex lg:items-center lg:gap-2 shrink-0">
                <Link
                  to="/login"
                  className="px-3 py-1.5 text-sm font-medium text-primary-700 hover:text-primary-800 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 rounded"
                >
                  Connexion
                </Link>
                <Link
                  to="/register"
                  className="px-3 py-1.5 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 rounded"
                >
                  Créer un compte
                </Link>
              </div>
            )}

            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 lg:hidden">
              {user ? (
                <>
                  <NotificationBell />
                  <HeaderUserBadge user={user} compact />
                </>
              ) : null}
              <button
                ref={mobileNavToggleRef}
                type="button"
                onClick={() => setMobileOpen((o) => !o)}
                className="p-2.5 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500"
                aria-expanded={mobileOpen}
                aria-controls="mobile-nav-menu"
                aria-label={mobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              >
                {mobileOpen ? (
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                ) : (
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>

        {mobileOpen && (
          <div
            ref={mobileMenuPanelRef}
            id="mobile-nav-menu"
            className="lg:hidden border-t border-gray-200 bg-white menu-enter shadow-lg max-h-[min(70vh,calc(100dvh-3.5rem))] overflow-hidden flex flex-col"
            role="dialog"
            aria-modal="true"
            aria-label="Menu de navigation"
          >
            <div className="pt-2 pb-4 px-4 space-y-1 overflow-y-auto overscroll-contain flex-1 min-h-0">
              {user ? (
                <>
                  <p className="px-3 pt-1 pb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                    Compte et infos
                  </p>
                  <Link
                    to="/a-propos"
                    onClick={closeMobileNavFromAction}
                    className={linkClass(location.pathname === '/a-propos')}
                  >
                    À propos
                  </Link>
                  <Link
                    to="/profile"
                    data-tour="nav-profile"
                    onClick={closeMobileNavFromAction}
                    className={linkClass(location.pathname.startsWith('/profile'))}
                  >
                    Mon espace
                  </Link>
                </>
              ) : null}

              {!user ? (
                <div className="pt-3 mt-3 border-t border-gray-200 space-y-2">
                  <Link
                    to="/login"
                    onClick={closeMobileNavFromAction}
                    className="block w-full text-left px-3 py-2 text-sm font-medium text-primary-700 hover:bg-primary-50 rounded-md"
                  >
                    Connexion
                  </Link>
                  <Link
                    to="/register"
                    onClick={closeMobileNavFromAction}
                    className="block w-full text-left px-3 py-2 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 rounded-md"
                  >
                    Créer un compte
                  </Link>
                </div>
              ) : null}
              <div className="pt-3 mt-3 border-t border-gray-200 space-y-1">
                <Link
                  to="/politique-confidentialite"
                  onClick={closeMobileNavFromAction}
                  className={linkClass(normalizedPath === '/politique-confidentialite')}
                >
                  Politique de confidentialité
                </Link>
                <Link
                  to="/cgu"
                  onClick={closeMobileNavFromAction}
                  className={linkClass(normalizedPath === '/cgu')}
                >
                  Conditions d&apos;utilisation
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>
      )}

      {showOnboarding && !blockApp && (
        <OnboardingTour
          key={onboardingRun}
          enabled={showOnboarding}
          userId={userId ?? undefined}
          steps={onboardingSteps}
          startAtHome={onboardingFromHome}
          hidden={mobileOpen}
          onFinish={() => {
            manualOnboardingRef.current = false;
            setShowOnboarding(false);
            setOnboardingFromHome(false);
          }}
        />
      )}

      <main
        id="main"
        className={
          isMarketingHome
            ? 'flex-1 min-w-0 w-full max-w-none mx-0 px-0 pt-0 pb-0 box-border overflow-x-hidden'
            : `flex-1 min-w-0 w-full mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-8 box-border overflow-x-hidden ${
                normalizedPath.startsWith('/applications') ? 'max-w-screen-2xl' : 'max-w-7xl'
              } ${
                showOnboarding && !blockApp
                  ? 'pb-[calc(17rem+env(safe-area-inset-bottom,0px))] lg:pb-16'
                  : 'pb-4 lg:pb-safe'
              }`
        }
        role="main"
      >
        {blockApp ? (
          <LegalAcceptance />
        ) : (
          <PageTransition className="min-w-0 w-full max-w-full">
            <Outlet />
          </PageTransition>
        )}
      </main>

      {user && !blockApp ? <MobileBottomNav /> : null}

      {!isMarketingHome ? <Footer /> : null}
    </div>
    </NotificationsProvider>
  );
};

export default Layout;
