import { useState, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { aiService } from '../services/supabaseService';
import toast from '../components/toast';
import { userFacingErrorMessage } from '../utils/errorMessage';
import { normalizeJobOfferUrl } from '../utils/jobOfferUrl';
import { offerTextFromMetadata } from '../utils/jobOfferImport';
import { isSubstantialOfferText } from '../utils/offerPageText';
import { CvthequeVisibility } from '../components/CvthequeVisibility';

/** Affiche un texte type markdown de façon lisible (titres ##, listes -, gras **) */
const renderInlineMarkdown = (raw: string) => {
  const parts: React.ReactNode[] = [];
  let remaining = raw;
  let key = 0;
  while (remaining.length > 0) {
    const boldStart = remaining.indexOf('**');
    if (boldStart === -1) {
      if (remaining) parts.push(<span key={key++}>{remaining}</span>);
      break;
    }
    if (boldStart > 0) parts.push(<span key={key++}>{remaining.slice(0, boldStart)}</span>);
    const boldEnd = remaining.indexOf('**', boldStart + 2);
    if (boldEnd === -1) {
      parts.push(<span key={key++}>{remaining.slice(boldStart)}</span>);
      break;
    }
    parts.push(<strong key={key++} className="font-semibold text-gray-900">{remaining.slice(boldStart + 2, boldEnd)}</strong>);
    remaining = remaining.slice(boldEnd + 2);
  }
  return <>{parts}</>;
};

const SimpleMarkdown = ({ text }: { text: string }) => {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={blocks.length} className="list-disc list-inside space-y-1 my-2 text-gray-700">
          {listItems.map((item, i) => (
            <li key={i}>{renderInlineMarkdown(item.replace(/^-\s*/, '').trim())}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('## ')) {
      flushList();
      blocks.push(
        <h2 key={blocks.length} className="text-lg font-semibold text-gray-900 mt-4 mb-2 first:mt-0">
          {renderInlineMarkdown(trimmed.replace(/^##\s*/, ''))}
        </h2>
      );
    } else if (trimmed.startsWith('- ')) {
      listItems.push(trimmed);
    } else if (trimmed) {
      flushList();
      blocks.push(
        <p key={blocks.length} className="my-1 text-gray-700">
          {renderInlineMarkdown(trimmed)}
        </p>
      );
    } else {
      flushList();
    }
  });
  flushList();

  return <div className="space-y-0 prose prose-sm max-w-none">{blocks}</div>;
};

const OPTIONS = [
  { id: 'resume' as const, label: 'Résumé de l\'offre', description: 'Poste, compétences clés, points à retenir' },
  { id: 'cv' as const, label: 'Adapter mon CV', description: 'Mots-clés, compétences et expériences à mettre en avant' },
  { id: 'lettre' as const, label: 'Adapter ma lettre', description: 'Accroche, arguments, formulation' },
  { id: 'entretien' as const, label: 'Préparer l\'entretien', description: 'Points à ne pas oublier, questions à anticiper' },
];

const AnalyserOffre = () => {
  const [searchParams] = useSearchParams();
  const [jobOfferUrl, setJobOfferUrl] = useState('');
  const [offerText, setOfferText] = useState('');
  const [options, setOptions] = useState({ resume: true, cv: true, lettre: true, entretien: true });
  const [advice, setAdvice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = searchParams.get('jobUrl') || searchParams.get('url');
    if (!q?.trim()) return;
    try {
      const normalized = normalizeJobOfferUrl(decodeURIComponent(q.trim()));
      if (normalized.startsWith('http://') || normalized.startsWith('https://')) {
        setJobOfferUrl(normalized);
      }
    } catch {
      /* param mal encodé : ignoré */
    }
  }, [searchParams]);

  useEffect(() => {
    if (advice !== null && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [advice]);

  const hasUrl = jobOfferUrl.trim().length > 10;
  const textIsReady = isSubstantialOfferText(offerText);
  const canSubmit = hasUrl || textIsReady;
  const atLeastOneOption = options.resume || options.cv || options.lettre || options.entretien;

  const toggleOption = (id: keyof typeof options) => {
    setOptions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleLoadFromUrl = async () => {
    const raw = jobOfferUrl.trim();
    if (!raw) {
      toast.error('Collez d’abord l’URL de l’offre.');
      return;
    }
    const url = normalizeJobOfferUrl(raw);
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      toast.error('URL invalide : utilisez une adresse commençant par https:// (ou www.…).');
      return;
    }
    setJobOfferUrl(url);
    setFetchingUrl(true);
    try {
      const meta = await aiService.fetchJobMetadataFromUrl(url);
      const extracted = offerTextFromMetadata(meta);
      if (extracted) {
        setOfferText((prev) => {
          if (!prev.trim() || extracted.length > prev.trim().length + 40) return extracted;
          const marker = extracted.slice(0, Math.min(60, extracted.length));
          if (prev.includes(marker)) return prev;
          return `${extracted}\n\n---\n${prev.trim()}`;
        });
      }
      if (!extracted || !isSubstantialOfferText(extracted)) {
        toast(
          'Le lien n’a pas donné le corps de l’offre. Collez l’annonce complète (missions, profil, compétences) : sinon les conseils restent vagues.',
          { duration: 7000 }
        );
        return;
      }
      toast.success('Offre complète récupérée depuis le lien. Vérifiez-la puis lancez l’analyse.');
    } catch (e: unknown) {
      toast.error(userFacingErrorMessage(e, 'Impossible de charger le texte depuis cette URL.'));
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleAnalyze = async () => {
    if (!canSubmit) {
      toast.error(
        offerText.trim().length >= 80
          ? 'Ce texte ressemble à un extrait. Collez l’annonce complète (missions, profil, compétences), ou indiquez le lien.'
          : 'Indiquez le lien de l’offre ou collez l’annonce complète.'
      );
      return;
    }
    if (!atLeastOneOption) {
      toast.error('Cochez au moins un type de conseils.');
      return;
    }
    setLoading(true);
    setAdvice(null);
    try {
      const result = await aiService.analyzeJobOffer({
        jobOfferUrl: textIsReady ? undefined : jobOfferUrl.trim() || undefined,
        offerText: offerText.trim() || undefined,
        focusResume: options.resume,
        focusCV: options.cv,
        focusLettre: options.lettre,
        focusEntretien: options.entretien,
      });
      if (!result.advice.trim()) {
        throw new Error('L’analyse n’a retourné aucun conseil. Réessayez ou collez plus de texte.');
      }
      if (result.offerText.length > offerText.trim().length) {
        setOfferText(result.offerText);
      }
      setAdvice(result.advice);
      toast.success('Analyse terminée');
    } catch (error: unknown) {
      toast.error(userFacingErrorMessage(error, 'Impossible d’analyser l’offre.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto stack-page">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-gray-900 sm:text-2xl">
          Analyser une offre d&apos;emploi
        </h1>
        <p className="mt-1 text-sm text-gray-600 sm:text-base">
          Indiquez le lien : l’offre complète (missions, profil, compétences) est récupérée pour l’analyse. Vous pouvez aussi coller le texte.
        </p>
      </div>

      {/* Étape 1 : Saisir l'offre */}
      <div className="bg-white shadow rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-gray-200 bg-gray-50">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-primary-600 text-white text-sm font-bold mr-2">1</span>
          <span className="font-semibold text-gray-900">Saisir l'offre</span>
        </div>
        <div className="p-4 sm:p-6 space-y-5">
          <div>
            <label htmlFor="job-offer-url" className="block text-sm font-medium text-gray-700 mb-1">
              Lien de l'offre
            </label>
            <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
              <input
                type="text"
                inputMode="url"
                autoComplete="url"
                id="job-offer-url"
                value={jobOfferUrl}
                onChange={(e) => setJobOfferUrl(e.target.value)}
                placeholder="https://..."
                className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 sm:text-sm min-h-[44px]"
                disabled={loading || fetchingUrl}
              />
              <button
                type="button"
                onClick={() => void handleLoadFromUrl()}
                disabled={!jobOfferUrl.trim() || loading || fetchingUrl}
                className="shrink-0 inline-flex justify-center items-center min-h-[44px] px-4 py-2.5 rounded-lg text-sm font-medium bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto"
              >
                {fetchingUrl ? 'Chargement…' : 'Charger depuis l’URL'}
              </button>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Le lien sert à récupérer les missions, le profil et les compétences. Si le site bloque la lecture, collez l’annonce complète ci-dessous.
            </p>
          </div>
          <div>
            <label htmlFor="offer-text" className="block text-sm font-medium text-gray-700 mb-1">
              Texte de l'offre
            </label>
            <textarea
              id="offer-text"
              rows={12}
              value={offerText}
              onChange={(e) => setOfferText(e.target.value)}
              placeholder="Collez ici le contenu de l'offre : titre du poste, mission, profil recherché, compétences, lieu..."
              className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
              disabled={loading || fetchingUrl}
            />
            <p className="mt-1 text-xs text-gray-500">
              Collez les missions, le profil et les compétences. Un titre ou une accroche seule donne des conseils trop vagues.
            </p>
          </div>
        </div>
      </div>

      {/* Étape 2 : Options */}
      <div className="bg-white shadow rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-gray-200 bg-gray-50">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-primary-600 text-white text-sm font-bold mr-2">2</span>
          <span className="font-semibold text-gray-900">Types de conseils</span>
        </div>
        <div className="p-4 sm:p-6">
          <p className="text-sm text-gray-600 mb-4">
            Cochez les conseils que vous voulez recevoir (au moins un).
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {OPTIONS.map((opt) => (
              <label
                key={opt.id}
                className={`flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-colors ${
                  options[opt.id]
                    ? 'border-primary-500 bg-primary-50/50'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <input
                  type="checkbox"
                  checked={options[opt.id]}
                  onChange={() => toggleOption(opt.id)}
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  disabled={loading}
                />
                <div>
                  <span className="font-medium text-gray-900">{opt.label}</span>
                  <p className="text-xs text-gray-500 mt-0.5">{opt.description}</p>
                </div>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Bouton d'analyse */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="text-sm text-gray-500">
          L'analyse utilise l'IA et peut prendre quelques secondes.
        </p>
        <button
          type="button"
          onClick={handleAnalyze}
          disabled={loading || fetchingUrl || !canSubmit || !atLeastOneOption}
          className="w-full sm:w-auto inline-flex items-center justify-center min-h-[44px] px-6 py-3 rounded-lg font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {loading ? (
            <>
              <svg className="animate-spin -ml-1 mr-2 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" aria-hidden>
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Analyse en cours...
            </>
          ) : (
            'Analyser l\'offre et obtenir mes conseils'
          )}
        </button>
      </div>

      {/* Résultat */}
      {advice !== null && (
        <div ref={resultRef} className="bg-white shadow-lg rounded-xl border border-gray-200 overflow-hidden" id="conseils-offre">
          <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-gray-200 bg-primary-50">
            <h2 className="text-xl font-semibold text-gray-900">Vos conseils pour cette offre</h2>
            <p className="text-sm text-gray-600 mt-1">
              Utilisez ces points pour adapter votre CV, votre lettre et préparer l'entretien.
            </p>
          </div>
          <div className="p-4 sm:p-6">
            <div className="rounded-lg bg-gray-50/80 p-5 text-left min-h-[200px] border border-gray-100">
              <SimpleMarkdown text={advice} />
            </div>
          </div>
        </div>
      )}

      {advice !== null && (
        <CvthequeVisibility offerText={offerText} jobUrl={jobOfferUrl} />
      )}
    </div>
  );
};

export default AnalyserOffre;
