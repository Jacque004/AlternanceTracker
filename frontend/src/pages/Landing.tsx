import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Logo from '../components/Logo';
import shotDashboard from '../../../img/1.png';
import shotStats from '../../../img/2.png';
import shotCandidatures from '../../../img/Mes_candidatures.png';
import shotOffres from '../../../img/offre_emploie.png';
import shotCalendrier from '../../../img/Calendrier.png';
import shotRythme from '../../../img/Calendrier_rythme.png';
import shotCv from '../../../img/Préparer_candidature.png';
import shotLettres from '../../../img/Modèles_lm.png';
import shotOffre from '../../../img/analyser_offremploi.png';
import shotCoaching from '../../../img/Coaching_alternance.png';

const DEMO_SHOTS = [
  {
    src: shotDashboard,
    label: 'Tableau de bord',
    alt: 'Tableau de bord : raccourcis Offres, Candidatures, Rythme et Préparer, puis les objectifs de la semaine.',
    width: 1357,
    height: 777,
  },
  {
    src: shotStats,
    label: 'Statistiques',
    alt: 'Répartition des candidatures par statut et histogramme des candidatures par mois.',
    width: 1555,
    height: 817,
  },
  {
    src: shotCandidatures,
    label: 'Candidatures',
    alt: 'Liste des candidatures avec les statuts Envoyée et Refus, et les boutons Kanban, Liste et export.',
    width: 1867,
    height: 837,
  },
  {
    src: shotOffres,
    label: 'Offres',
    alt: 'Recherche d’offres d’alternance et de stage, avec filtres et alerte e-mail.',
    width: 1885,
    height: 757,
  },
  {
    src: shotCalendrier,
    label: 'Calendrier',
    alt: 'Calendrier du mois avec les entretiens, les relances et l’historique des entretiens passés.',
    width: 1652,
    height: 802,
  },
  {
    src: shotRythme,
    label: 'Rythme',
    alt: 'Calendrier de rythme : zone de vacances, jours d’école et d’entreprise, lien à envoyer au recruteur.',
    width: 1498,
    height: 867,
  },
  {
    src: shotCv,
    label: 'CV',
    alt: 'Éditeur de CV : import PDF, enregistrement, export et conseils alternance.',
    width: 1320,
    height: 697,
  },
  {
    src: shotLettres,
    label: 'Lettres',
    alt: 'Formulaire pour générer une lettre de motivation à partir de l’entreprise et du poste.',
    width: 1375,
    height: 707,
  },
  {
    src: shotOffre,
    label: 'Analyser une offre',
    alt: 'Saisie d’une offre d’emploi par lien ou par texte collé.',
    width: 1332,
    height: 830,
  },
  {
    src: shotCoaching,
    label: 'Coaching',
    alt: 'Page de coaching : CV, lettre, stratégie de recherche, réseau, entretien et relances.',
    width: 1117,
    height: 787,
  },
] as const;

const benefits = [
  {
    title: 'Suivi des candidatures',
    text: 'Chaque entreprise, son statut et la prochaine relance restent au même endroit.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
      />
    ),
  },
  {
    title: 'Conseils CV',
    text: 'Un CV et une lettre préparés à partir de l’offre, pas un modèle générique.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
      />
    ),
  },
  {
    title: 'Statistiques',
    text: 'Tu vois d’un coup d’œil ce qui avance, et où il faut relancer.',
    icon: (
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
      />
    ),
  },
] as const;

const steps = [
  {
    title: 'Créer un compte',
    text: 'Inscription gratuite, sans carte bancaire.',
  },
  {
    title: 'Ajouter ses candidatures',
    text: 'Entreprise, offre, statut : tu poses tout ce qui est en cours.',
  },
  {
    title: 'Suivre sa progression',
    text: 'Le tableau de bord montre les réponses, les relances et la suite.',
  },
] as const;

function Icon({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary-700 ring-1 ring-primary-100">
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden>
        {children}
      </svg>
    </span>
  );
}

function TryButton({ className = '' }: { className?: string }) {
  return (
    <Link to="/register" className={`btn-primary shrink-0 px-3 sm:px-5 ${className}`}>
      <span className="sm:hidden">S’inscrire</span>
      <span className="hidden sm:inline">Créer un compte</span>
    </Link>
  );
}

function DemoWindow() {
  const [index, setIndex] = useState(0);
  const shot = DEMO_SHOTS[index];
  const last = DEMO_SHOTS.length - 1;
  const listRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const moveFocus = useRef(false);

  const goTo = (next: number, withFocus = false) => {
    moveFocus.current = withFocus;
    setIndex(next);
  };

  useEffect(() => {
    const list = listRef.current;
    const tab = tabRefs.current[index];
    if (list && tab) {
      const left = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
      list.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    }
    if (moveFocus.current) {
      tabRefs.current[index]?.focus();
      moveFocus.current = false;
    }
  }, [index]);

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const next =
      event.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : event.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    goTo(next, true);
  };

  return (
    <figure className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-card">
      <div role="tabpanel" id="demo-panel" aria-labelledby={`demo-tab-${index}`}>
        <img
          src={shot.src}
          alt={shot.alt}
          width={shot.width}
          height={shot.height}
          className="block h-auto w-full bg-gray-50"
        />
      </div>
      <figcaption className="flex flex-col gap-3 border-t border-gray-200 px-3 py-3 sm:px-4">
        <p className="px-1 text-sm font-semibold text-gray-900">
          {shot.label}
          <span className="ml-2 font-normal text-gray-500">
            {index + 1} sur {DEMO_SHOTS.length}
          </span>
        </p>
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            aria-label="Capture précédente"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            onClick={() => goTo(index === 0 ? last : index - 1)}
          >
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12.5 4.5 7 10l5.5 5.5" />
            </svg>
          </button>
          <div
            ref={listRef}
            className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="tablist"
            aria-label="Captures de l’application"
          >
            {DEMO_SHOTS.map((item, itemIndex) => {
              const selected = itemIndex === index;
              return (
                <button
                  key={item.label}
                  ref={(node) => {
                    tabRefs.current[itemIndex] = node;
                  }}
                  id={`demo-tab-${itemIndex}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="demo-panel"
                  aria-label={item.label}
                  tabIndex={selected ? 0 : -1}
                  className={`shrink-0 overflow-hidden rounded-md border-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
                    selected ? 'border-primary-600' : 'border-transparent opacity-80 hover:opacity-100'
                  }`}
                  onClick={() => goTo(itemIndex)}
                  onKeyDown={onTabKeyDown}
                >
                  <img
                    src={item.src}
                    alt=""
                    width={96}
                    height={64}
                    draggable={false}
                    className="pointer-events-none h-14 w-[4.75rem] object-cover object-top sm:h-16 sm:w-24"
                  />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-label="Capture suivante"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            onClick={() => goTo(index === last ? 0 : index + 1)}
          >
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 4.5 13 10l-5.5 5.5" />
            </svg>
          </button>
        </div>
      </figcaption>
    </figure>
  );
}

export default function Landing() {
  return (
    <div className="w-full min-w-0 bg-white text-gray-900">
      <header className="sticky top-0 z-30 border-b border-gray-200/80 bg-white/95 backdrop-blur-md pt-safe">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-3 py-2 sm:px-6 lg:px-8">
          <Link
            to="/"
            aria-label="AlternanceTracker, accueil"
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <Logo markOnly className="h-9 w-9 sm:hidden" />
            <Logo className="hidden h-10 w-auto sm:block" />
          </Link>
          <nav className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2" aria-label="Navigation">
            <Link
              to="/a-propos"
              className="hidden min-h-[44px] items-center whitespace-nowrap rounded-lg px-2 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 sm:inline-flex sm:px-3"
            >
              À propos
            </Link>
            <Link
              to="/login"
              className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-lg px-2 py-2 text-sm font-medium text-primary-700 hover:bg-primary-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 sm:px-3"
            >
              Connexion
            </Link>
            <TryButton className="whitespace-nowrap" />
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgb(224_242_254_/_0.9),transparent_58%)]"
          aria-hidden
        />
        <div className="relative mx-auto max-w-3xl px-4 pb-8 pt-8 text-center sm:px-6 sm:pb-14 sm:pt-16">
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-4xl sm:leading-tight">
            De ta première candidature à l’alternance signée.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-gray-600 sm:text-lg">
            AlternanceTracker aide les étudiants à suivre chaque candidature, améliorer leur CV et voir où ils en sont.
          </p>
        </div>
      </section>

      <section className="border-t border-gray-100">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:py-16 sm:px-6 lg:px-8">
          <h2 className="text-xl font-bold tracking-tight text-gray-900 sm:text-2xl">Ce que tu y gagnes</h2>
          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {benefits.map((item) => (
              <article key={item.title} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card">
                <Icon>{item.icon}</Icon>
                <h3 className="mt-4 text-lg font-semibold text-gray-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{item.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:py-16 sm:px-6 lg:px-8">
        <h2 className="text-xl font-bold tracking-tight text-gray-900 sm:text-2xl">Comment ça marche</h2>
        <ol className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card">
              <span className="text-sm font-semibold text-primary-700">Étape {index + 1}</span>
              <h3 className="mt-2 text-lg font-semibold text-gray-900">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 pb-10 sm:px-6 sm:pb-16 lg:px-8" aria-label="Démo du produit">
        <DemoWindow />
      </section>

      <section className="border-t border-gray-100">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:py-16 sm:px-6 lg:px-8">
          <h2 className="text-xl font-bold tracking-tight text-gray-900 sm:text-2xl">Tes données restent privées</h2>
          <p className="mt-6 max-w-3xl text-sm leading-relaxed text-gray-600 sm:text-base">
            Candidatures, CV et notes sont liés à ton compte. Ces données ne sont jamais revendues. Tu peux supprimer ton compte, et ce qui va avec, depuis ton espace.
          </p>
          <p className="mt-5 text-sm">
            <Link to="/politique-confidentialite" className="font-medium text-primary-700 hover:text-primary-800">
              Lire la politique de confidentialité
            </Link>
          </p>
        </div>
      </section>

      <footer className="border-t border-gray-200 bg-white pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]" role="contentinfo">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-8 lg:px-8">
          <Logo className="h-8 w-auto" />
          <nav
            className="flex w-full flex-col items-center gap-1 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-end sm:gap-x-5"
            aria-label="Pied de page"
          >
            <Link to="/a-propos" className="flex min-h-[44px] items-center justify-center px-2 text-sm text-gray-600 hover:text-primary-700 sm:min-h-0 sm:px-0">
              À propos
            </Link>
            <Link to="/politique-confidentialite" className="flex min-h-[44px] items-center justify-center px-2 text-center text-sm text-gray-600 hover:text-primary-700 sm:min-h-0 sm:px-0">
              Politique de confidentialité
            </Link>
            <Link to="/cgu" className="flex min-h-[44px] items-center justify-center px-2 text-center text-sm text-gray-600 hover:text-primary-700 sm:min-h-0 sm:px-0">
              Conditions générales d&apos;utilisation
            </Link>
          </nav>
          <p className="text-center text-sm text-gray-500 sm:hidden">© {new Date().getFullYear()} AlternanceTracker</p>
        </div>
        <p className="mx-auto hidden max-w-6xl px-6 pb-2 text-sm text-gray-500 sm:block lg:px-8">© {new Date().getFullYear()} AlternanceTracker</p>
      </footer>
    </div>
  );
}
