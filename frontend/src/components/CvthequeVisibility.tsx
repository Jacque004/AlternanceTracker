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

export function CvthequeResultView({ result }: { result: CvthequeResult }) {
  return (
    <div className="space-y-6">
      <p className="text-sm text-gray-700">
        Score de visibilité estimé : <span className="font-semibold text-gray-900">{result.score_visibilite}/100</span>
      </p>
      <div className="space-y-4">
        {result.recherches.map((recherche) => {
          const diagnostic = result.diagnostic.find((item) => item.niveau === recherche.niveau);
          const label = NIVEAU_LABEL[recherche.niveau];
          return (
            <section key={recherche.niveau} className="rounded-xl border border-gray-200 p-4">
              <h3 className="text-base font-semibold text-gray-900">Recherche {label}</h3>
              <p className="mt-1 text-sm text-gray-700">{recherche.profil}</p>
              <div className="mt-3 space-y-3">
                <CopyField
                  label="Poste actuel ou recherché"
                  value={recherche.poste}
                  copyLabel={`Copier le champ Poste actuel ou recherché pour la recherche ${label}`}
                />
                <CopyField
                  label="Recherche sur tout le CV"
                  value={recherche.tout_le_cv}
                  copyLabel={`Copier le champ Recherche sur tout le CV pour la recherche ${label}`}
                />
              </div>
              <div className="mt-3">
                <p className="text-xs font-medium text-gray-600">Filtres conseillés</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-gray-700">
                  {recherche.filtres.map((filtre) => (
                    <li key={filtre}>{filtre}</li>
                  ))}
                </ul>
              </div>
              {diagnostic ? (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-emerald-50 p-3">
                    <p className="text-xs font-semibold text-emerald-900">Mots-clés présents</p>
                    <KeywordList
                      empty="Aucun mot-clé de cette recherche n’est encore dans le CV."
                      items={diagnostic.mots_presents.map((item) => `${item.mot} (${OU_LABEL[item.ou]})`)}
                    />
                  </div>
                  <div className="rounded-lg bg-amber-50 p-3">
                    <p className="text-xs font-semibold text-amber-950">Vous les avez, écrivez-les</p>
                    <KeywordList
                      empty="Rien à ajouter de ce que vous possédez déjà."
                      items={diagnostic.mots_absents_possedes}
                    />
                  </div>
                  <div className="rounded-lg bg-gray-50 p-3">
                    <p className="text-xs font-semibold text-gray-800">Axe de progression</p>
                    <KeywordList
                      empty="Pas de compétence manquante signalée pour cette recherche."
                      items={diagnostic.mots_absents_non_possedes}
                    />
                  </div>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
      <p className="text-sm text-gray-600">
        Les mots de l’axe de progression décrivent ce qu’il vous reste à apprendre. À ne pas inventer sur le CV.
      </p>
      <section>
        <h3 className="text-base font-semibold text-gray-900">Plan d’action</h3>
        <ol className="mt-3 space-y-3">
          {result.actions.map((action) => (
            <li key={`${action.rang}-${action.titre}`} className="rounded-lg border border-gray-200 p-3">
              <p className="text-sm font-semibold text-gray-900">
                {action.rang}. {action.titre}
              </p>
              <p className="mt-1 text-sm text-gray-700">{action.detail}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function KeywordList({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <p className="mt-1 text-sm text-gray-600">{empty}</p>;
  return (
    <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-gray-800">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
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
          On simule les recherches qu’un recruteur pourrait lancer dans la CVthèque Hellowork pour cette offre, puis on regarde si votre CV y apparaît.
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
