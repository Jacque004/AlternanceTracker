import { useEffect, useRef, useState } from 'react';
import toast from './toast';
import { aiService, applicationService, cvService } from '../services/supabaseService';
import { cvthequeSimulationService } from '../services/cvthequeService';
import type { Application, UserCV } from '../types';
import { userFacingErrorMessage } from '../utils/errorMessage';
import { normalizeJobOfferUrl } from '../utils/jobOfferUrl';
import { queryClient } from '../query/client';
import { isSupabaseSchemaError } from '../utils/supabaseSchema';
import {
  CVTHEQUE_DISCLAIMER,
  NIVEAU_LABEL,
  OU_LABEL,
  cvContentToPlainText,
  withoutJobBoardNames,
  type CvthequeAction,
  type CvthequeDiagnostic,
  type CvthequeNiveau,
  type CvthequeOu,
  type CvthequeResult,
} from '../utils/cvthequeVisibility';

interface CvthequeVisibilityProps {
  offerText: string;
  jobUrl: string;
}

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success('Copié');
  } catch {
    toast.error('Impossible de copier. Sélectionnez le texte à la main.');
  }
}

function CopyField({ label, value, copyLabel }: { label: string; value: string; copyLabel: string }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-gray-600">{label}</p>
        <button
          type="button"
          onClick={() => void copyText(value)}
          aria-label={copyLabel}
          className="inline-flex min-h-[44px] items-center rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Copier
        </button>
      </div>
      <pre className="whitespace-pre-wrap break-words rounded-lg border border-gray-200 bg-gray-50 p-3 font-sans text-sm text-gray-900">
        {value}
      </pre>
    </div>
  );
}

function normalizeKey(value: string): string {
  return value.trim().toLocaleLowerCase('fr-FR');
}

function uniqueTexts(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const text = value.trim();
    const key = normalizeKey(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

function mergePresents(diagnostic: CvthequeDiagnostic[]): { mot: string; ou: CvthequeOu[] }[] {
  const map = new Map<string, { mot: string; ou: CvthequeOu[] }>();
  for (const item of diagnostic) {
    for (const present of item.mots_presents) {
      const mot = present.mot.trim();
      const key = normalizeKey(mot);
      if (!key) continue;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, { mot, ou: [present.ou] });
        continue;
      }
      if (!existing.ou.includes(present.ou)) existing.ou.push(present.ou);
    }
  }
  return [...map.values()];
}

function absentUnique(
  diagnostic: CvthequeDiagnostic[],
  field: 'mots_absents_possedes' | 'mots_absents_non_possedes',
  exclude: Set<string>,
): string[] {
  return uniqueTexts(diagnostic.flatMap((item) => item[field])).filter((mot) => !exclude.has(normalizeKey(mot)));
}

function scoreSentence(score: number): string {
  if (score >= 70) return 'Votre CV reprend déjà l’essentiel de ce qu’un recruteur cherche pour cette offre.';
  if (score >= 40) return 'Une partie des mots est déjà là. Écrire ceux que vous possédez vraiment rend le CV plus visible.';
  return 'Pour cette offre, votre CV apparaît encore peu dans les recherches.';
}

function scoreBarClass(score: number): string {
  if (score >= 70) return 'bg-emerald-500';
  if (score >= 40) return 'bg-primary-500';
  return 'bg-amber-500';
}

function actionTitle(action: CvthequeAction): string {
  const stripped = action.titre.replace(/^\d+\s*[.)\-–]\s*/, '').trim();
  return stripped || action.titre;
}

function KeywordChips({ items, tone }: { items: string[]; tone: 'write' | 'learn' }) {
  const className = tone === 'write'
    ? 'bg-primary-50 text-primary-900 ring-1 ring-primary-100'
    : 'bg-gray-100 text-gray-700';
  return (
    <ul className="mt-2 flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item} className={`rounded-full px-3 py-1 text-sm ${className}`}>{item}</li>
      ))}
    </ul>
  );
}

export function CvthequeResultView({ result }: { result: CvthequeResult }) {
  const shown = withoutJobBoardNames(result);
  const [niveau, setNiveau] = useState<CvthequeNiveau>('large');
  const [learnOpen, setLearnOpen] = useState(false);
  const [searchesOpen, setSearchesOpen] = useState(false);
  const presents = mergePresents(shown.diagnostic);
  const presentKeys = new Set(presents.map((item) => normalizeKey(item.mot)));
  const toWrite = absentUnique(shown.diagnostic, 'mots_absents_possedes', presentKeys);
  const excluded = new Set([...presentKeys, ...toWrite.map((mot) => normalizeKey(mot))]);
  const toLearn = absentUnique(shown.diagnostic, 'mots_absents_non_possedes', excluded);
  const active = shown.recherches.find((item) => item.niveau === niveau) ?? shown.recherches[0];

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-gray-50 p-4">
        <div className="flex items-end justify-between gap-3">
          <p className="text-sm font-medium text-gray-700">Visibilité estimée</p>
          <p className="text-2xl font-semibold tabular-nums text-gray-900">{shown.score_visibilite}/100</p>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-200" aria-hidden>
          <div
            className={`h-full rounded-full ${scoreBarClass(shown.score_visibilite)}`}
            style={{ width: `${shown.score_visibilite}%` }}
          />
        </div>
        <p className="mt-2 text-sm text-gray-700">{scoreSentence(shown.score_visibilite)}</p>
      </div>

      <section>
        <h3 className="text-base font-semibold text-gray-900">À écrire dans votre CV</h3>
        {toWrite.length > 0 ? (
          <>
            <p className="mt-1 text-sm text-gray-600">
              Vous les avez déjà. Ajoutez-les dans le titre, les compétences ou l’expérience concernée.
            </p>
            <KeywordChips items={toWrite} tone="write" />
          </>
        ) : (
          <p className="mt-1 text-sm text-gray-600">Ce que vous savez déjà figure dans le CV.</p>
        )}
      </section>

      {presents.length > 0 ? (
        <section>
          <h3 className="text-base font-semibold text-gray-900">Déjà dans le CV</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {presents.map((item) => (
              <li key={item.mot} className="rounded-full bg-emerald-50 px-3 py-1 text-sm text-emerald-950">
                <span>{item.mot}</span>
                <span className="text-emerald-800"> · {item.ou.map((ou) => OU_LABEL[ou]).join(', ')}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <h3 className="text-base font-semibold text-gray-900">Par où commencer</h3>
        <ol className="mt-2 divide-y divide-gray-100">
          {shown.actions.map((action) => (
            <li key={`${action.rang}-${action.titre}`} className="py-3 first:pt-1">
              <p className="text-sm font-semibold text-gray-900">
                {action.rang}. {actionTitle(action)}
              </p>
              <p className="mt-1 text-sm text-gray-700">{action.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      {toLearn.length > 0 ? (
        <div>
          <p className="text-sm text-gray-600">
            Les autres mots décrivent ce qu’il vous reste à apprendre. À ne pas inventer sur le CV.
          </p>
          <button
            type="button"
            aria-expanded={learnOpen}
            onClick={() => setLearnOpen((open) => !open)}
            className="mt-2 inline-flex min-h-[44px] items-center text-sm font-medium text-primary-700 hover:text-primary-800"
          >
            {learnOpen ? 'Masquer ces mots' : `Voir ces mots (${toLearn.length})`}
          </button>
          {learnOpen ? <KeywordChips items={toLearn} tone="learn" /> : null}
        </div>
      ) : null}

      <div className="rounded-xl border border-gray-200">
        <button
          type="button"
          aria-expanded={searchesOpen}
          onClick={() => setSearchesOpen((open) => !open)}
          className="flex min-h-[44px] w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-gray-900 hover:bg-gray-50"
        >
          Ce qu’un recruteur taperait
          <span aria-hidden className="font-normal text-gray-400">{searchesOpen ? '–' : '+'}</span>
        </button>
        {searchesOpen && active ? (
          <div className="space-y-4 border-t border-gray-200 px-4 py-4">
            <p className="text-sm text-gray-600">Choisissez un niveau, puis copiez les deux champs dans la CVthèque.</p>
            <div className="flex rounded-lg bg-gray-100 p-1" role="tablist" aria-label="Niveau de recherche">
              {shown.recherches.map((recherche) => {
                const selected = active.niveau === recherche.niveau;
                return (
                  <button
                    key={recherche.niveau}
                    type="button"
                    role="tab"
                    id={`recherche-tab-${recherche.niveau}`}
                    aria-selected={selected}
                    aria-controls={`recherche-${recherche.niveau}`}
                    onClick={() => setNiveau(recherche.niveau)}
                    className={`min-h-[44px] flex-1 rounded-md px-2 text-sm font-medium ${selected ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                  >
                    {NIVEAU_LABEL[recherche.niveau]}
                  </button>
                );
              })}
            </div>
            <div role="tabpanel" id={`recherche-${active.niveau}`} aria-labelledby={`recherche-tab-${active.niveau}`} className="space-y-4">
              <p className="text-sm text-gray-700">{active.profil}</p>
              <CopyField
                label="Poste actuel ou recherché"
                value={active.poste}
                copyLabel={`Copier le champ Poste actuel ou recherché pour la recherche ${NIVEAU_LABEL[active.niveau]}`}
              />
              <CopyField
                label="Recherche sur tout le CV"
                value={active.tout_le_cv}
                copyLabel={`Copier le champ Recherche sur tout le CV pour la recherche ${NIVEAU_LABEL[active.niveau]}`}
              />
              {active.filtres.length > 0 ? (
                <div>
                  <p className="text-xs font-medium text-gray-600">Filtres conseillés</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {active.filtres.map((filtre) => (
                      <li key={filtre} className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-800">{filtre}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function CvthequeVisibility({ offerText, jobUrl }: CvthequeVisibilityProps) {
  const [cvs, setCvs] = useState<UserCV[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [source, setSource] = useState<'saved' | 'paste'>('paste');
  const [selectedCvId, setSelectedCvId] = useState('');
  const [paste, setPaste] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CvthequeResult | null>(null);
  const [applicationId, setApplicationId] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [position, setPosition] = useState('');
  const sourceChosen = useRef(false);
  const pasteRef = useRef('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [cvList, appPage] = await Promise.all([
          cvService.getAll().catch(() => [] as UserCV[]),
          applicationService.getAll({ page: 1, pageSize: 100, sortBy: 'created_at', sortOrder: 'desc' }).catch(() => ({ data: [], total: 0 })),
        ]);
        if (cancelled) return;
        setCvs(cvList);
        setApplications(appPage.data);
        if (cvList.length > 0) {
          setSelectedCvId((current) => current || cvList[0].id);
          if (!sourceChosen.current && pasteRef.current.trim().length === 0) {
            setSource('saved');
          }
        }
        const normalizedUrl = jobUrl.trim() ? normalizeJobOfferUrl(jobUrl.trim()) : '';
        const match = normalizedUrl
          ? appPage.data.find((app) => app.jobUrl && normalizeJobOfferUrl(app.jobUrl) === normalizedUrl)
          : undefined;
        if (match) setApplicationId(String(match.id));
      } catch {
        /* le collage du CV reste possible */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [jobUrl]);

  const selectedCv = cvs.find((cv) => cv.id === selectedCvId) ?? null;
  const cvText = source === 'paste' ? paste : selectedCv ? cvContentToPlainText(selectedCv.content) : '';

  const handleSimulate = async () => {
    setError(null);
    if (offerText.trim().length < 80) {
      setError('Le texte de l’offre est trop court. Collez l’offre complète (au moins 80 caractères) avant de simuler.');
      return;
    }
    if (cvText.trim().length < 30) {
      setError(
        source === 'paste'
          ? 'Collez votre CV (au moins 30 caractères) pour lancer la simulation.'
          : 'Le CV sélectionné est trop court. Complétez-le ou collez le texte de votre CV.',
      );
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const next = await aiService.simulateCvtheque({ offerText: offerText.trim(), cvText: cvText.trim() });
      setResult(next);
      toast.success('Simulation terminée');
    } catch (err) {
      setError(userFacingErrorMessage(err, 'L’IA est indisponible pour le moment. Réessayez dans quelques minutes.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!result) return;
    setError(null);
    if (!applicationId) {
      const company = companyName.trim();
      const role = position.trim();
      if (company.length < 2 || role.length < 2) {
        setError('Choisissez une candidature, ou indiquez l’entreprise et le poste pour en créer une.');
        return;
      }
    }
    setSaving(true);
    try {
      let targetId = Number(applicationId);
      if (!applicationId) {
        const company = companyName.trim();
        const role = position.trim();
        const created = await applicationService.create({
          companyName: company,
          position: role,
          status: 'to_apply',
          jobUrl: jobUrl.trim() || undefined,
        });
        targetId = created.id;
        setApplications((prev) => [created, ...prev]);
        setApplicationId(String(created.id));
      }
      await cvthequeSimulationService.save({
        applicationId: targetId,
        userCvId: source === 'saved' ? selectedCv?.id ?? null : null,
        cvUpdatedAt: source === 'saved' ? selectedCv?.updatedAt ?? null : null,
        jobUrl: jobUrl.trim() || null,
        offerText: offerText.trim(),
        result,
      });
      await queryClient.invalidateQueries({ queryKey: ['cvtheque-simulations'] });
      await queryClient.invalidateQueries({ queryKey: ['applications'] });
      toast.success(`Score de visibilité enregistré : ${result.score_visibilite}/100`);
    } catch (err) {
      if (isSupabaseSchemaError(err as { message?: string; code?: string })) {
        setError('La visibilité CVthèque n’est pas encore activée. Appliquez la migration puis réessayez.');
      } else {
        setError(userFacingErrorMessage(err, 'Impossible d’enregistrer le score sur cette candidature.'));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg" id="visibilite-cvtheque">
      <div className="border-b border-gray-200 bg-primary-50 px-4 py-3 sm:px-6 sm:py-4">
        <h2 className="text-xl font-semibold text-gray-900">Comment les recruteurs vont vous trouver</h2>
        <p className="mt-1 text-sm text-gray-700">
          On compare votre CV aux recherches d’un recruteur pour cette offre, puis on indique les mots à écrire en premier.
        </p>
        <p className="mt-2 text-sm font-medium text-gray-900">{CVTHEQUE_DISCLAIMER}</p>
      </div>
      <div className="space-y-5 p-4 sm:p-6">
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-gray-900">Votre CV</legend>
          {cvs.length > 0 ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-gray-800">
                <input
                  type="radio"
                  name="cv-source"
                  checked={source === 'saved'}
                  onChange={() => {
                    sourceChosen.current = true;
                    setSource('saved');
                  }}
                  disabled={loading}
                />
                CV enregistré
              </label>
              <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-gray-800">
                <input
                  type="radio"
                  name="cv-source"
                  checked={source === 'paste'}
                  onChange={() => {
                    sourceChosen.current = true;
                    setSource('paste');
                  }}
                  disabled={loading}
                />
                Coller le texte
              </label>
            </div>
          ) : null}
          {source === 'saved' && cvs.length > 0 ? (
            <label className="block text-sm text-gray-700">
              Choisir un CV
              <select
                value={selectedCvId}
                onChange={(event) => setSelectedCvId(event.target.value)}
                disabled={loading}
                className="mt-1 block w-full min-h-[44px] rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                {cvs.map((cv) => (
                  <option key={cv.id} value={cv.id}>{cv.title}</option>
                ))}
              </select>
            </label>
          ) : (
            <label className="block text-sm text-gray-700">
              Texte du CV
              <textarea
                value={paste}
                onChange={(event) => {
                  pasteRef.current = event.target.value;
                  sourceChosen.current = true;
                  setPaste(event.target.value);
                }}
                rows={8}
                disabled={loading}
                placeholder="Collez ici votre CV : titre, formation, expériences, compétences, outils…"
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900"
              />
            </label>
          )}
        </fieldset>

        <button
          type="button"
          onClick={() => void handleSimulate()}
          disabled={loading}
          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-primary-600 px-5 py-3 text-sm font-medium text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {loading ? 'Simulation en cours…' : 'Lancer la simulation'}
        </button>
        {loading ? (
          <p className="text-sm text-gray-600">Cela peut prendre jusqu’à 30 secondes.</p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        ) : null}

        {result ? (
          <>
            <CvthequeResultView result={result} />
            <div className="space-y-3 rounded-xl border border-gray-200 p-4">
              <h3 className="text-base font-semibold text-gray-900">Afficher le score dans Mes candidatures</h3>
              <p className="text-sm text-gray-600">
                Le score se met à jour quand vous modifiez le CV enregistré utilisé pour cette simulation, puis que vous cliquez sur Mettre à jour.
              </p>
              {applications.length > 0 ? (
                <label className="block text-sm text-gray-700">
                  Candidature
                  <select
                    value={applicationId}
                    onChange={(event) => setApplicationId(event.target.value)}
                    className="mt-1 block w-full min-h-[44px] rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  >
                    <option value="">Nouvelle candidature</option>
                    {applications.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.companyName} — {app.position}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {!applicationId ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-sm text-gray-700">
                    Entreprise
                    <input
                      value={companyName}
                      onChange={(event) => setCompanyName(event.target.value)}
                      className="mt-1 block w-full min-h-[44px] rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-sm text-gray-700">
                    Poste
                    <input
                      value={position}
                      onChange={(event) => setPosition(event.target.value)}
                      className="mt-1 block w-full min-h-[44px] rounded-lg border border-gray-300 px-3 py-2 text-sm"
                    />
                  </label>
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-primary-600 px-5 py-3 text-sm font-medium text-primary-700 hover:bg-primary-50 disabled:opacity-50 sm:w-auto"
              >
                {saving ? 'Enregistrement…' : 'Enregistrer le score'}
              </button>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
