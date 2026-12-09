import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from '../components/toast';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { applicationService, dashboardService } from '../services/supabaseService';
import { cvthequeSimulationService } from '../services/cvthequeService';
import { VisibilityScore } from '../components/VisibilityScore';
import type { Application, ApplicationListParams } from '../types';
import { SkeletonList } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';
import { ApplicationsKanban } from '../components/ApplicationsKanban';
import { userFacingErrorMessage } from '../utils/errorMessage';
import {
  APPLICATION_STATUS_OPTIONS,
  applicationStatusBadgeClass,
  applicationStatusLabel,
  type ApplicationStatus,
} from '../utils/applicationStatus';
import {
  formatDisplayDate,
  formatDisplayTime,
  formatLocalDateIso,
  formatTodayDisplay,
} from '../utils/dateDisplay';
import { queryKeys } from '../query/keys';
import { invalidateApplicationCaches, queryClient } from '../query/client';

const VIEW_STORAGE_KEY = 'applications-view';

const SORT_OPTIONS: { value: ApplicationListParams['sortBy']; label: string }[] = [
  { value: 'created_at', label: 'Date d\'ajout' },
  { value: 'application_date', label: 'Date de candidature' },
  { value: 'company_name', label: 'Entreprise (A–Z)' },
  { value: 'status', label: 'Statut' },
];

function exportCSV(apps: Application[]) {
  const headers = [
    'Entreprise',
    'Poste',
    'Statut',
    'Date candidature',
    'Date réponse',
    'Date entretien',
    'Heure',
    'Lieu entretien',
    'Lieu',
    'Salaire',
    'Dernière relance',
    'Date création',
    'Notes',
    'URL',
  ];
  const rows = apps.map((a) => [
    a.companyName,
    a.position,
    applicationStatusLabel(a.status),
    formatDisplayDate(a.applicationDate),
    formatDisplayDate(a.responseDate),
    formatDisplayDate(a.interviewDate),
    formatDisplayTime(a.interviewTime),
    a.interviewPlace || '',
    a.location || '',
    a.salaryRange || '',
    formatDisplayDate(a.lastRelanceAt),
    formatDisplayDate(a.createdAt),
    (a.notes || '').replace(/\n/g, ' '),
    a.jobUrl || '',
  ]);
  const csv = [headers.join(';'), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';'))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `candidatures-${formatLocalDateIso()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function exportPDF(apps: Application[]) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;
  const rows = apps
    .map(
      (a) =>
        `<tr>
          <td>${a.companyName}</td>
          <td>${a.position}</td>
          <td>${applicationStatusLabel(a.status)}</td>
          <td>${formatDisplayDate(a.applicationDate)}</td>
          <td>${formatDisplayDate(a.responseDate)}</td>
          <td>${formatDisplayDate(a.interviewDate)} ${formatDisplayTime(a.interviewTime)}</td>
        </tr>`
    )
    .join('');
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>Mes candidatures</title>
        <style>
          body { font-family: sans-serif; padding: 20px; color: #111; }
          h1 { font-size: 1.5rem; margin-bottom: 1rem; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
          th { background: #f5f5f5; }
        </style>
      </head>
      <body>
        <h1>Mes candidatures – ${formatTodayDisplay()}</h1>
        <table>
          <thead>
            <tr>
              <th>Entreprise</th>
              <th>Poste</th>
              <th>Statut</th>
              <th>Date candidature</th>
              <th>Date réponse</th>
              <th>Entretien</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.print();
  printWindow.close();
}

async function exportPDFDashboard() {
  const [result, stats] = await Promise.all([
    applicationService.getAll({ sortBy: 'created_at', sortOrder: 'desc' }),
    dashboardService.getStatistics(),
  ]);
  const recent = result.data.slice(0, 15);
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;
  const rows = recent
    .map(
      (a) =>
        `<tr>
          <td>${a.companyName}</td>
          <td>${a.position}</td>
          <td>${applicationStatusLabel(a.status)}</td>
          <td>${formatDisplayDate(a.applicationDate)}</td>
        </tr>`
    )
    .join('');
  const statsHtml = stats
    ? `<div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:16px;">
        <span><strong>Total:</strong> ${stats.total}</span>
        <span><strong>À postuler:</strong> ${stats.toApply}</span>
        <span><strong>Envoyées:</strong> ${stats.pending}</span>
        <span><strong>Relancées:</strong> ${stats.followedUp}</span>
        <span><strong>Entretiens:</strong> ${stats.interview}</span>
        <span><strong>Offres:</strong> ${stats.accepted}</span>
        <span><strong>Refus:</strong> ${stats.rejected}</span>
      </div>`
    : '';
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>Tableau de bord – AlternanceTracker</title>
        <style>
          body { font-family: sans-serif; padding: 20px; color: #111; }
          h1 { font-size: 1.25rem; margin-bottom: 8px; }
          h2 { font-size: 1rem; margin: 16px 0 8px; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #ddd; padding: 6px 8px; text-align: left; }
          th { background: #f5f5f5; }
        </style>
      </head>
      <body>
        <h1>Tableau de bord – ${formatTodayDisplay()}</h1>
        ${statsHtml}
        <h2>Dernières candidatures</h2>
        <table>
          <thead>
            <tr>
              <th>Entreprise</th>
              <th>Poste</th>
              <th>Statut</th>
              <th>Date candidature</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.print();
  printWindow.close();
}

const PAGE_SIZE = 20;

function readStoredView(): 'kanban' | 'list' {
  try {
    const stored = localStorage.getItem(VIEW_STORAGE_KEY);
    if (stored === 'list' || stored === 'kanban') return stored;
  } catch {
    /* ignore */
  }
  return 'kanban';
}

const Applications = () => {
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [searchDebounced, setSearchDebounced] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<ApplicationListParams['sortBy']>('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [view, setView] = useState<'kanban' | 'list'>(readStoredView);
  const [movingId, setMovingId] = useState<number | null>(null);
  const [recalculatingId, setRecalculatingId] = useState<number | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const listParams = useMemo((): ApplicationListParams => {
    const params: ApplicationListParams = { sortBy, sortOrder };
    if (statusFilter) params.status = statusFilter;
    if (searchDebounced.trim()) params.search = searchDebounced.trim();
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;
    return params;
  }, [statusFilter, searchDebounced, dateFrom, dateTo, sortBy, sortOrder]);

  const listQuery = useQuery({
    queryKey: [...queryKeys.applications.list(listParams), view, page] as const,
    queryFn: () =>
      view === 'kanban'
        ? applicationService
            .getAllMatchingUnpaginated(listParams)
            .then((data) => ({ data, total: data.length }))
        : applicationService.getAll({ ...listParams, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  const visibilityQuery = useQuery({
    queryKey: queryKeys.cvtheque.all,
    queryFn: () => cvthequeSimulationService.listSummaries(),
  });

  const visibilityById = useMemo(() => {
    const map: Record<number, { score: number; stale: boolean }> = {};
    for (const item of visibilityQuery.data ?? []) {
      map[item.applicationId] = { score: item.score, stale: item.stale };
    }
    return map;
  }, [visibilityQuery.data]);

  const handleRecalculateVisibility = async (id: number) => {
    setRecalculatingId(id);
    try {
      const score = await cvthequeSimulationService.recalculate(id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.cvtheque.all });
      toast.success(`Score de visibilité mis à jour : ${score}/100`);
    } catch (err) {
      toast.error(userFacingErrorMessage(err, 'Impossible de mettre à jour le score de visibilité.'));
    } finally {
      setRecalculatingId(null);
    }
  };

  const list = listQuery.data?.data ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isPending && !listQuery.data;
  const activeFilterCount =
    Number(Boolean(statusFilter)) +
    Number(Boolean(dateFrom)) +
    Number(Boolean(dateTo)) +
    Number(sortBy !== 'created_at') +
    Number(sortOrder !== 'desc');

  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, searchDebounced, dateFrom, dateTo, sortBy, sortOrder, view]);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, view);
    } catch {
      /* ignore */
    }
  }, [view]);

  useEffect(() => {
    if (listQuery.error) {
      toast.error(userFacingErrorMessage(listQuery.error, 'Impossible de charger les candidatures.'));
    }
  }, [listQuery.error]);

  const handleStatusChange = async (id: number, status: ApplicationStatus) => {
    setMovingId(id);
    try {
      const updated = await applicationService.update(id, { status });
      await invalidateApplicationCaches();
      toast.success(`${updated.companyName} → ${applicationStatusLabel(updated.status)}`);
    } catch (err) {
      toast.error(userFacingErrorMessage(err, 'Impossible de changer le statut.'));
    } finally {
      setMovingId(null);
    }
  };

  const handleMarkRelance = async (id: number) => {
    setMovingId(id);
    try {
      const updated = await applicationService.markRelance(id);
      await invalidateApplicationCaches();
      toast.success(`${updated.companyName} : relance enregistrée`);
    } catch (err) {
      toast.error(userFacingErrorMessage(err, 'Impossible d’enregistrer la relance.'));
    } finally {
      setMovingId(null);
    }
  };

  return (
    <div className="stack-page page-shell">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 sm:gap-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">Mes candidatures</h1>
          <p className="mt-1 text-sm sm:text-base text-gray-600">
            <span className="sm:hidden">Choisissez une étape, déplacez une carte, ou passez en liste.</span>
            <span className="hidden sm:inline">
              Glissez une carte d’une étape à l’autre. Les silences de plus de 7 jours sont signalés.
            </span>
          </p>
        </div>
        <div className="flex flex-col gap-2.5 w-full sm:w-auto">
          <div className="flex gap-2">
            <Link
              to="/applications/new"
              className="flex-1 sm:flex-none inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-medium transition-colors duration-200"
            >
              Ajouter
            </Link>
            <div data-tour="applications-views" className="inline-flex flex-1 sm:flex-none rounded-lg border border-gray-200 p-0.5 bg-gray-50">
              <button
                type="button"
                onClick={() => setView('kanban')}
                className={`flex-1 min-h-[44px] px-3 rounded-md text-sm font-medium ${
                  view === 'kanban' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
                }`}
              >
                Kanban
              </button>
              <button
                type="button"
                onClick={() => setView('list')}
                className={`flex-1 min-h-[44px] px-3 rounded-md text-sm font-medium ${
                  view === 'list' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
                }`}
              >
                Liste
              </button>
            </div>
          </div>
          <details className="sm:hidden rounded-lg border border-gray-200 bg-white">
            <summary className="min-h-[44px] px-4 py-2.5 text-sm font-medium text-gray-700 cursor-pointer list-none flex items-center justify-between">
              Exporter
              <span aria-hidden className="text-gray-400">▾</span>
            </summary>
            <div className="px-3 pb-3 grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (total === 0) return;
                  setExporting(true);
                  try {
                    const apps = await applicationService.getAllMatchingUnpaginated({
                      sortBy,
                      sortOrder,
                      status: statusFilter || undefined,
                      search: searchDebounced.trim() || undefined,
                      dateFrom: dateFrom || undefined,
                      dateTo: dateTo || undefined,
                    });
                    exportCSV(apps);
                    toast.success(`Export CSV : ${apps.length} candidature(s)`);
                  } catch (err) {
                    toast.error(userFacingErrorMessage(err, 'Impossible d’exporter le CSV'));
                  } finally {
                    setExporting(false);
                  }
                }}
                disabled={total === 0 || exporting}
                className="inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium disabled:opacity-50"
              >
                {exporting ? 'Export…' : 'Export CSV'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (total === 0) return;
                  setExporting(true);
                  try {
                    const apps = await applicationService.getAllMatchingUnpaginated({
                      sortBy,
                      sortOrder,
                      status: statusFilter || undefined,
                      search: searchDebounced.trim() || undefined,
                      dateFrom: dateFrom || undefined,
                      dateTo: dateTo || undefined,
                    });
                    exportPDF(apps);
                    toast.success(`Export PDF : ${apps.length} candidature(s)`);
                  } catch (err) {
                    toast.error(userFacingErrorMessage(err, 'Impossible d’exporter le PDF'));
                  } finally {
                    setExporting(false);
                  }
                }}
                disabled={total === 0 || exporting}
                className="inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium disabled:opacity-50"
              >
                Export PDF
              </button>
              <button
                type="button"
                onClick={() => exportPDFDashboard()}
                className="inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium"
              >
                PDF Tableau de bord
              </button>
            </div>
          </details>
          <div className="hidden sm:flex sm:flex-wrap gap-2 xl:justify-end">
          <button
            type="button"
            onClick={async () => {
              if (total === 0) return;
              setExporting(true);
              try {
                const apps = await applicationService.getAllMatchingUnpaginated({
                  sortBy,
                  sortOrder,
                  status: statusFilter || undefined,
                  search: searchDebounced.trim() || undefined,
                  dateFrom: dateFrom || undefined,
                  dateTo: dateTo || undefined,
                });
                exportCSV(apps);
                toast.success(`Export CSV : ${apps.length} candidature(s)`);
              } catch (err) {
                toast.error(userFacingErrorMessage(err, 'Impossible d’exporter le CSV'));
              } finally {
                setExporting(false);
              }
            }}
            disabled={total === 0 || exporting}
            className="inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium disabled:opacity-50 transition-colors duration-200"
          >
            {exporting ? 'Export…' : 'Export CSV'}
          </button>
          <button
            type="button"
            onClick={async () => {
              if (total === 0) return;
              setExporting(true);
              try {
                const apps = await applicationService.getAllMatchingUnpaginated({
                  sortBy,
                  sortOrder,
                  status: statusFilter || undefined,
                  search: searchDebounced.trim() || undefined,
                  dateFrom: dateFrom || undefined,
                  dateTo: dateTo || undefined,
                });
                exportPDF(apps);
                toast.success(`Export PDF : ${apps.length} candidature(s)`);
              } catch (err) {
                toast.error(userFacingErrorMessage(err, 'Impossible d’exporter le PDF'));
              } finally {
                setExporting(false);
              }
            }}
            disabled={total === 0 || exporting}
            className="inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium disabled:opacity-50 transition-colors duration-200"
          >
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => exportPDFDashboard()}
            className="inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium"
          >
            PDF Tableau de bord
          </button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-card border border-gray-200 overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-gray-200 space-y-4">
          <input
            type="search"
            placeholder="Rechercher (entreprise, poste, notes…)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full min-w-0 rounded-lg border-gray-300 text-base sm:text-sm py-2.5 min-h-[44px] focus:border-primary-500 focus:ring-primary-500"
          />
          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-800"
            >
              {filtersOpen ? 'Masquer les filtres' : `Filtres${activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}`}
            </button>
            {activeFilterCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('');
                  setDateFrom('');
                  setDateTo('');
                  setSortBy('created_at');
                  setSortOrder('desc');
                }}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg px-3 text-sm font-medium text-primary-700"
              >
                Effacer
              </button>
            ) : null}
          </div>
          <div className={`${filtersOpen ? 'grid' : 'hidden'} md:grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 sm:gap-4 xl:items-end`}>
            <label className="flex flex-col gap-1 min-w-0">
              <span className="text-xs font-medium text-gray-600">Statut</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full min-w-0 min-h-[44px] rounded-lg border-gray-300 text-base sm:text-sm py-2.5 focus:border-primary-500 focus:ring-primary-500"
              >
                <option value="">Tous</option>
                {APPLICATION_STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 min-w-0">
              <span className="text-xs font-medium text-gray-600">Du</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full min-w-0 min-h-[44px] rounded-lg border-gray-300 text-base sm:text-sm py-2.5 focus:border-primary-500 focus:ring-primary-500"
              />
            </label>
            <label className="flex flex-col gap-1 min-w-0">
              <span className="text-xs font-medium text-gray-600">Au</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full min-w-0 min-h-[44px] rounded-lg border-gray-300 text-base sm:text-sm py-2.5 focus:border-primary-500 focus:ring-primary-500"
              />
            </label>
            <label className="flex flex-col gap-1 min-w-0">
              <span className="text-xs font-medium text-gray-600">Tri</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy((e.target.value as ApplicationListParams['sortBy']))}
                className="w-full min-w-0 min-h-[44px] rounded-lg border-gray-300 text-base sm:text-sm py-2.5 focus:border-primary-500 focus:ring-primary-500"
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 min-w-0">
              <span className="text-xs font-medium text-gray-600">Ordre</span>
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as 'asc' | 'desc')}
                className="w-full min-w-0 min-h-[44px] rounded-lg border-gray-300 text-base sm:text-sm py-2.5 focus:border-primary-500 focus:ring-primary-500"
              >
                <option value="desc">Récent / Z→A</option>
                <option value="asc">Ancien / A→Z</option>
              </select>
            </label>
          </div>
        </div>
        <div className={view === 'kanban' ? 'p-3 sm:p-4' : 'overflow-x-auto'}>
          {loading ? (
            <div className="p-6 sm:p-8">
              <SkeletonList lines={8} />
            </div>
          ) : list.length === 0 ? (
            <EmptyState
              className="mx-4 my-6 sm:mx-6"
              title="Aucune candidature pour l’instant"
              description="Enregistrez une candidature pour la suivre dans le pipeline (À postuler → Offre / Refus)."
              icon="📋"
            >
              <Link
                to="/applications/new"
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 transition-colors min-h-[44px]"
              >
                Ajouter une candidature
              </Link>
            </EmptyState>
          ) : view === 'kanban' ? (
            <ApplicationsKanban
              applications={list}
              onStatusChange={handleStatusChange}
              onMarkRelance={handleMarkRelance}
              movingId={movingId}
              visibilityById={visibilityById}
              onRecalculateVisibility={(id) => void handleRecalculateVisibility(id)}
              recalculatingId={recalculatingId}
            />
          ) : (
            <>
            <ul className="divide-y divide-gray-200">
              {list.map((app) => (
                <li key={app.id} className="flex flex-col sm:flex-row sm:items-stretch gap-2 sm:gap-2 p-2 sm:p-0 transition-colors duration-150">
                  <Link
                    to={`/applications/${app.id}/edit`}
                    className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 p-3 sm:p-4 hover:bg-gray-50 transition-colors duration-150 flex-1 min-w-0 min-h-[44px] rounded-lg"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-gray-900 truncate">{app.companyName}</p>
                      <p className="text-sm text-gray-500 break-words">{app.position}</p>
                      {(app.applicationDate || app.notes || (app.status === 'interview' && app.interviewDate) || app.lastRelanceAt) && (
                        <p className="text-xs text-gray-400 mt-1 break-words leading-relaxed">
                          {formatDisplayDate(app.applicationDate)}
                          {app.status === 'interview' && app.interviewDate && (
                            <> · Entretien {formatDisplayDate(app.interviewDate)}{app.interviewTime ? ` ${formatDisplayTime(app.interviewTime)}` : ''}{app.interviewPlace ? ` – ${app.interviewPlace}` : ''}</>
                          )}
                          {app.status === 'followed_up' && app.lastRelanceAt && (
                            <> · Relancé le {formatDisplayDate(app.lastRelanceAt)}</>
                          )}
                          {app.notes && ` · ${app.notes.slice(0, 50)}${app.notes.length > 50 ? '…' : ''}`}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 text-sm font-medium px-2 py-1 rounded ${applicationStatusBadgeClass(app.status)}`}
                    >
                      {applicationStatusLabel(app.status)}
                    </span>
                  </Link>
                  {visibilityById[app.id] ? (
                    <div className="px-3 sm:px-0 sm:self-center">
                      <VisibilityScore
                        score={visibilityById[app.id].score}
                        stale={visibilityById[app.id].stale}
                        updating={recalculatingId === app.id}
                        companyName={app.companyName}
                        onUpdate={() => void handleRecalculateVisibility(app.id)}
                      />
                    </div>
                  ) : null}
                  <Link
                    to={`/preparer/lettres?company=${encodeURIComponent(app.companyName)}&position=${encodeURIComponent(app.position)}`}
                    className="shrink-0 inline-flex items-center justify-center min-w-[44px] min-h-[44px] sm:min-h-0 sm:min-w-0 px-3 py-2 text-sm text-primary-600 hover:bg-primary-50 rounded-lg self-end sm:self-center"
                    title="Générer une lettre"
                  >
                    <span className="sm:hidden">✉️ Générer une lettre</span>
                    <span className="hidden sm:inline">✉️</span>
                  </Link>
                </li>
              ))}
            </ul>
            {total > PAGE_SIZE && (
              <div className="px-4 sm:px-5 py-4 border-t border-gray-200 flex flex-col-reverse sm:flex-row sm:items-center gap-3 sm:justify-between">
                <p className="text-sm text-gray-600 text-center sm:text-left">
                  {((page - 1) * PAGE_SIZE) + 1} – {Math.min(page * PAGE_SIZE, total)} sur {total}
                </p>
                <div className="flex gap-2 justify-center sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="min-h-[44px] px-4 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Précédent
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage((p) => p + 1)}
                    disabled={page * PAGE_SIZE >= total}
                    className="min-h-[44px] px-4 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    Suivant
                  </button>
                </div>
              </div>
            )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Applications;
