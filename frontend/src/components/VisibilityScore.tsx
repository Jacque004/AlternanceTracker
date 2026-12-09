interface VisibilityScoreProps {
  score: number;
  stale?: boolean;
  updating?: boolean;
  companyName: string;
  onUpdate?: () => void;
}

export function VisibilityScore({ score, stale, updating, companyName, onUpdate }: VisibilityScoreProps) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-800">
        Visibilité {score}/100
      </span>
      {stale ? <span className="text-xs font-medium text-amber-900">CV modifié</span> : null}
      {stale && onUpdate ? (
        <button
          type="button"
          data-kanban-nodrag=""
          disabled={updating}
          onClick={onUpdate}
          aria-label={`Mettre à jour le score de visibilité pour ${companyName}`}
          className="inline-flex min-h-[44px] items-center rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50 sm:min-h-9"
        >
          {updating ? 'Mise à jour…' : 'Mettre à jour'}
        </button>
      ) : null}
    </div>
  );
}
