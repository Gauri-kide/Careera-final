import type { UserProfile } from '../types';

/** What LinkedIn shares with us after "Continue with LinkedIn" (name, verified email, photo). */
export interface LinkedInPrefill {
  signupToken: string;
  role: 'student' | 'organizer';
  name: string;
  email: string;
  photoUrl: string;
  hints: Partial<UserProfile>;
}

export type LinkedInRedirectResult =
  | { type: 'login'; user: UserProfile }
  | { type: 'signup'; prefill: LinkedInPrefill }
  | { type: 'error'; message: string };

export interface LinkedInConfigStatus {
  enabled: boolean;
  demoMode: boolean;
}

export async function getLinkedInConfigStatus(): Promise<LinkedInConfigStatus> {
  try {
    const res = await fetch('/api/auth/linkedin/config');
    if (!res.ok) return { enabled: false, demoMode: true };
    const data = (await res.json()) as { enabled?: boolean; demoMode?: boolean };
    return {
      enabled: Boolean(data.enabled),
      demoMode: Boolean(data.demoMode),
    };
  } catch {
    return { enabled: false, demoMode: true };
  }
}

export async function isLinkedInEnabled(): Promise<boolean> {
  const status = await getLinkedInConfigStatus();
  return status.enabled || status.demoMode;
}

/** Sends the browser to LinkedIn. Whatever the user already typed in the sign-up form is kept as hints. */
export function startLinkedInLogin(
  role: 'student' | 'organizer',
  hints?: Partial<UserProfile>,
  intent?: 'login' | 'signup'
): void {
  const params = new URLSearchParams({ role });
  if (intent) params.set('intent', intent);
  if (hints && Object.keys(hints).length > 0) params.set('hints', JSON.stringify(hints));
  window.location.assign(`/api/auth/linkedin/start?${params.toString()}`);
}

/**
 * Call once on page load. If we were just redirected back from LinkedIn (?li_ticket=... or
 * ?li_error=...), trade the one-time ticket for the result and clean the address bar.
 */
export async function consumeLinkedInRedirect(): Promise<LinkedInRedirectResult | null> {
  const url = new URL(window.location.href);
  const ticket = url.searchParams.get('li_ticket');
  const error = url.searchParams.get('li_error');
  if (!ticket && !error) return null;

  url.searchParams.delete('li_ticket');
  url.searchParams.delete('li_error');
  window.history.replaceState({}, '', url.pathname + (url.search || '') + url.hash);

  if (error) return { type: 'error', message: error };

  try {
    const res = await fetch('/api/auth/linkedin/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket }),
    });
    const data = (await res.json()) as {
      status?: 'login' | 'signup';
      user?: UserProfile;
      signupToken?: string;
      role?: 'student' | 'organizer';
      linkedin?: { name: string; email: string; photoUrl: string };
      hints?: Partial<UserProfile>;
      error?: string;
    };
    if (!res.ok) return { type: 'error', message: data.error || 'LinkedIn sign-in failed. Please try again.' };
    if (data.status === 'login' && data.user) return { type: 'login', user: data.user };
    if (data.status === 'signup' && data.signupToken && data.linkedin) {
      return {
        type: 'signup',
        prefill: {
          signupToken: data.signupToken,
          role: data.role === 'organizer' ? 'organizer' : 'student',
          name: data.linkedin.name,
          email: data.linkedin.email,
          photoUrl: data.linkedin.photoUrl,
          hints: data.hints || {},
        },
      };
    }
    return { type: 'error', message: 'Unexpected response from the server. Please try again.' };
  } catch {
    return { type: 'error', message: 'Could not reach the server. Please try again.' };
  }
}
