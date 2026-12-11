import { afterEach, describe, expect, it } from 'vitest';
import { clearAccountBrowserData } from './accountLocalData';

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('clearAccountBrowserData', () => {
  it('retire le calendrier, les préférences du site et laisse le reste du navigateur', () => {
    localStorage.setItem('alternancetracker.rhythmCalendar.v1', 'rythme=2');
    localStorage.setItem('alternancetracker_last_seen_day:user-1', '2026-12-11');
    localStorage.setItem('alternancetracker_onboarding_seen_user-1', '1');
    localStorage.setItem('applications-view', 'kanban');
    localStorage.setItem('sb-project-auth-token', 'session');
    sessionStorage.setItem('alternancetracker_oauth_consent', '{}');
    sessionStorage.setItem('autre-site', '1');

    clearAccountBrowserData();

    expect(localStorage.getItem('alternancetracker.rhythmCalendar.v1')).toBeNull();
    expect(localStorage.getItem('alternancetracker_last_seen_day:user-1')).toBeNull();
    expect(localStorage.getItem('alternancetracker_onboarding_seen_user-1')).toBeNull();
    expect(localStorage.getItem('applications-view')).toBeNull();
    expect(localStorage.getItem('sb-project-auth-token')).toBe('session');
    expect(sessionStorage.getItem('alternancetracker_oauth_consent')).toBeNull();
    expect(sessionStorage.getItem('autre-site')).toBe('1');
  });
});
