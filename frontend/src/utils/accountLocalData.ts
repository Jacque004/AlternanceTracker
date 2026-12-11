import { clearRhythmLocalData } from './rhythmCalendar';

const EXTRA_LOCAL_KEYS = ['applications-view'];

function removeSiteKeys(storage: Storage): void {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key) continue;
    if (key.toLowerCase().includes('alternancetracker') || EXTRA_LOCAL_KEYS.includes(key)) {
      keys.push(key);
    }
  }
  for (const key of keys) storage.removeItem(key);
}

/** Retire les données du site dans ce navigateur après la suppression du compte. */
export function clearAccountBrowserData(): void {
  clearRhythmLocalData();
  try {
    removeSiteKeys(localStorage);
  } catch {
    // stockage local indisponible
  }
  try {
    removeSiteKeys(sessionStorage);
  } catch {
    // stockage de session indisponible
  }
}
