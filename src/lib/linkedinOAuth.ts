import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import type { UserProfile, UserRole } from '../types.ts';

/**
 * "Sign In with LinkedIn using OpenID Connect" (Authorization Code flow, server side).
 *
 *   browser ──GET /api/auth/linkedin/start──▶ server ──302──▶ LinkedIn consent screen
 *   LinkedIn ──302 /api/auth/linkedin/callback?code&state──▶ server
 *   server: code → access token → /v2/userinfo (name, email, photo)
 *   server ──302 /?li_ticket=<one-time>──▶ SPA ──POST /api/auth/linkedin/exchange──▶
 *        existing account → { status: 'login',  user }                       (logged in)
 *        new account      → { status: 'signup', linkedin: {name,email,photoUrl}, signupToken }
 *   SPA opens the sign-up form PRE-FILLED (user can edit everything except the verified email),
 *   then POST /api/auth/linkedin/complete { signupToken, college, branch, year, cgpa, interests, skills }
 *
 * LinkedIn's normal sign-in only shares name, email and photo - NOT skills or interests - so those
 * are filled in by the user on the form.
 *
 * Security notes
 *  - `state` is random, single-use, expires in 10 min and is also bound to the browser with an
 *    HttpOnly cookie (protects against login CSRF).
 *  - The client secret never leaves the server; tokens are never logged or sent to the browser.
 *  - The browser only receives a short-lived one-time ticket, never a profile or token in the URL.
 *  - Only verified LinkedIn emails are accepted, and admin accounts can never be reached through
 *    LinkedIn (they must use email + password).
 */

export interface LinkedInUserRecord {
  profile: UserProfile;
  password?: string;
  linkedinSub?: string;
}

export interface LinkedInRouteDeps {
  users: () => LinkedInUserRecord[];
  save: () => void;
  persistUser: (profile: UserProfile) => void | Promise<void>;
}

interface PendingState {
  role: UserRole;
  hints: Partial<UserProfile>;
  redirectUri: string;
  createdAt: number;
}

interface Ticket {
  createdAt: number;
  /** existing account that can be logged in straight away */
  uid?: string;
  /** new LinkedIn identity that still has to complete the sign-up form */
  signupToken?: string;
}

interface PendingSignup {
  sub: string;
  email: string;
  name: string;
  photoUrl: string;
  role: UserRole;
  hints: Partial<UserProfile>;
  createdAt: number;
}

interface LinkedInUserInfo {
  sub: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
  email?: string;
  email_verified?: boolean | string;
}

const STATE_TTL_MS = 10 * 60 * 1000;
const TICKET_TTL_MS = 60 * 1000;
const HTTP_TIMEOUT_MS = 10_000;
const MAX_PENDING = 2000;
const COOKIE_NAME = 'careerra_li_state';

const pendingStates = new Map<string, PendingState>();
const tickets = new Map<string, Ticket>();
const pendingSignups = new Map<string, PendingSignup>();
const SIGNUP_TTL_MS = 30 * 60 * 1000;

// Same list the rest of the app treats as platform administrators.
const PLATFORM_ADMIN_EMAILS = new Set([
  'krishnasayam943@gmail.com',
  'namitsvinode@gmail.com',
  'admin@careerra.edu',
]);

// ---------------------------------------------------------------------------
// Configuration (read lazily so changes to .env / tests take effect)
// ---------------------------------------------------------------------------
function env(name: string): string {
  return (process.env[name] || '').trim();
}

export function getLinkedInConfig() {
  const clientId = env('LINKEDIN_CLIENT_ID');
  const clientSecret = env('LINKEDIN_CLIENT_SECRET');
  const placeholder = (v: string) => !v || v.startsWith('YOUR_') || v.startsWith('MY_');
  const configured = !placeholder(clientId) && !placeholder(clientSecret);
  return {
    clientId,
    clientSecret,
    enabled: configured,
    demoMode: !configured,
    authUrl: env('LINKEDIN_AUTH_URL') || 'https://www.linkedin.com/oauth/v2/authorization',
    tokenUrl: env('LINKEDIN_TOKEN_URL') || 'https://www.linkedin.com/oauth/v2/accessToken',
    userInfoUrl: env('LINKEDIN_USERINFO_URL') || 'https://api.linkedin.com/v2/userinfo',
    scope: 'openid profile email',
  };
}

function resolveRedirectUri(req: Request): string {
  const explicit = env('LINKEDIN_REDIRECT_URI');
  if (explicit) return explicit;
  const appUrl = env('APP_URL');
  if (/^https?:\/\//i.test(appUrl)) {
    return `${appUrl.replace(/\/+$/, '')}/api/auth/linkedin/callback`;
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol).split(',')[0].trim();
  return `${proto}://${req.get('host')}/api/auth/linkedin/callback`;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function randomToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

function sweep(): void {
  const now = Date.now();
  for (const [k, v] of pendingStates) if (now - v.createdAt > STATE_TTL_MS) pendingStates.delete(k);
  for (const [k, v] of tickets) if (now - v.createdAt > TICKET_TTL_MS) tickets.delete(k);
  for (const [k, v] of pendingSignups) if (now - v.createdAt > SIGNUP_TTL_MS) pendingSignups.delete(k);
  while (pendingSignups.size > MAX_PENDING) pendingSignups.delete(pendingSignups.keys().next().value as string);
  while (pendingStates.size > MAX_PENDING) pendingStates.delete(pendingStates.keys().next().value as string);
  while (tickets.size > MAX_PENDING) tickets.delete(tickets.keys().next().value as string);
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

function setStateCookie(res: Response, value: string, secure: boolean, maxAgeSec: number): void {
  res.append(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(value)}; Path=/api/auth/linkedin; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${
      secure ? '; Secure' : ''
    }`
  );
}

const clean = (v: unknown, max: number): string => String(v ?? '').trim().slice(0, max);

function parseHints(raw: unknown): Partial<UserProfile> {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 4000) return {};
  try {
    const h = JSON.parse(raw) as Record<string, unknown>;
    const list = (v: unknown, n: number) =>
      Array.isArray(v) ? v.map((x) => clean(x, 60)).filter(Boolean).slice(0, n) : [];
    const out: Partial<UserProfile> = {};
    if (h.displayName) out.displayName = clean(h.displayName, 100);
    if (h.email) out.email = clean(h.email, 120);
    if (h.college) out.college = clean(h.college, 150);
    if (h.branch) out.branch = clean(h.branch, 80);
    if (h.year) out.year = Math.min(6, Math.max(1, Number(h.year) || 3));
    if (h.cgpa !== undefined) out.cgpa = Math.min(10, Math.max(0, Number(h.cgpa) || 8));
    const interests = list(h.interests, 15);
    const skills = list(h.skills, 20);
    if (interests.length) out.interests = interests;
    if (skills.length) out.skills = skills;
    return out;
  } catch {
    return {};
  }
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HTTP_TIMEOUT_MS);
  try {
    return (await fetch(url, { ...init, signal: controller.signal })) as unknown as Response;
  } finally {
    clearTimeout(timer);
  }
}

async function exchangeCodeForUserInfo(code: string, redirectUri: string): Promise<LinkedInUserInfo> {
  const cfg = getLinkedInConfig();
  const tokenRes = await fetchWithTimeout(cfg.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: redirectUri,
    }).toString(),
  });
  const tokenJson = (await (tokenRes as unknown as globalThis.Response).json().catch(() => ({}))) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!(tokenRes as unknown as globalThis.Response).ok || !tokenJson.access_token) {
    throw new Error(
      `LinkedIn rejected the sign-in (${tokenJson.error || 'token_error'}). ` +
        `Check the client id/secret and that the redirect URI matches exactly.`
    );
  }

  const infoRes = (await fetchWithTimeout(cfg.userInfoUrl, {
    headers: { Authorization: `Bearer ${tokenJson.access_token}`, Accept: 'application/json' },
  })) as unknown as globalThis.Response;
  if (!infoRes.ok) throw new Error('Could not read your LinkedIn profile. Please try again.');
  return (await infoRes.json()) as LinkedInUserInfo;
}

// ---------------------------------------------------------------------------
// Existing account -> log in.  New identity -> return the LinkedIn details for the sign-up form.
// ---------------------------------------------------------------------------
export type LinkedInResolution =
  | { kind: 'login'; profile: UserProfile }
  | { kind: 'signup'; sub: string; email: string; name: string; photoUrl: string };

export function resolveLinkedInIdentity(info: LinkedInUserInfo, deps: LinkedInRouteDeps): LinkedInResolution {
  const sub = clean(info.sub, 128);
  const email = clean(info.email, 254).toLowerCase();
  const verified = info.email_verified === true || info.email_verified === 'true';

  if (!sub) throw new Error('LinkedIn did not return an account id.');
  if (!email) {
    throw new Error(
      'LinkedIn did not share your email address. Allow email access and try again, or use email sign-up.'
    );
  }
  if (!verified) throw new Error('Your LinkedIn email address is not verified. Verify it on LinkedIn and retry.');

  if (PLATFORM_ADMIN_EMAILS.has(email)) {
    throw new Error('Administrator accounts must sign in with email and password.');
  }

  const users = deps.users();
  const existing =
    users.find((u) => u.linkedinSub === sub) ||
    users.find((u) => u.profile.email.toLowerCase() === email);

  if (existing) {
    if (existing.profile.role === 'admin' || PLATFORM_ADMIN_EMAILS.has(existing.profile.email.toLowerCase())) {
      throw new Error('Administrator accounts must sign in with email and password.');
    }
    existing.linkedinSub = sub;
    if (!existing.profile.photoUrl && info.picture) existing.profile.photoUrl = clean(info.picture, 2000);
    existing.profile.updatedAt = new Date().toISOString();
    deps.save();
    deps.persistUser(existing.profile);
    return { kind: 'login', profile: existing.profile };
  }

  const name =
    clean(info.name, 100) ||
    clean(`${info.given_name || ''} ${info.family_name || ''}`, 100) ||
    email.split('@')[0];
  return { kind: 'signup', sub, email, name, photoUrl: clean(info.picture, 2000) };
}

/** Validates the sign-up form that follows a LinkedIn login (same rules as /api/auth/signup). */
export function buildLinkedInProfile(
  pending: PendingSignup,
  body: Record<string, unknown>
): { profile?: UserProfile; error?: string } {
  const name = clean(body.displayName, 100) || pending.name;
  if (name.length < 2 || !/[a-zA-Z]{2,}/.test(name)) {
    return { error: 'Full name must be between 2 and 100 characters and include letters.' };
  }
  const college = clean(body.college, 150);
  if (college.length < 2) return { error: 'College or institution name must be between 2 and 150 characters.' };

  const year = Number(body.year ?? 3);
  if (!Number.isInteger(year) || year < 1 || year > 6) return { error: 'Study year must be between 1 and 6.' };

  const cgpa = Number(body.cgpa ?? 8);
  if (Number.isNaN(cgpa) || cgpa < 0 || cgpa > 10) return { error: 'CGPA must be between 0.0 and 10.0.' };

  const list = (v: unknown, n: number, len: number) =>
    Array.isArray(v) ? v.map((x) => clean(x, len)).filter(Boolean).slice(0, n) : [];
  const interests = list(body.interests, 15, 60);
  if (interests.length === 0) return { error: 'Select at least one preferred event category.' };
  const skills = list(body.skills, 20, 60);
  if (skills.length === 0) return { error: 'Provide at least one technical or creative skill.' };

  const photo = typeof body.photoUrl === 'string' ? body.photoUrl.trim().slice(0, 200000) : pending.photoUrl;
  const now = new Date().toISOString();
  return {
    profile: {
      uid: `li_${pending.sub.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60)}`,
      email: pending.email, // always the LinkedIn-verified address, never taken from the form
      displayName: name,
      photoUrl: photo,
      role: body.role === 'organizer' ? 'organizer' : 'student', // never admin
      organizerVerified: false,
      college,
      branch: clean(body.branch, 80) || 'Computer Science (CSE)',
      year,
      cgpa: Number(cgpa.toFixed(2)),
      interests,
      skills,
      pastEvents: [],
      createdAt: now,
      updatedAt: now,
    },
  };
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
export function registerLinkedInRoutes(app: Express, deps: LinkedInRouteDeps): void {
  const fail = (res: Response, message: string) => {
    setStateCookie(res, '', false, 0);
    res.redirect(`/?li_error=${encodeURIComponent(message)}`);
  };

  // Lets the UI know whether LinkedIn sign-in is configured (never exposes the secret).
  app.get('/api/auth/linkedin/config', (_req, res) => {
    const cfg = getLinkedInConfig();
    res.json({ enabled: cfg.enabled, demoMode: cfg.demoMode });
  });

  app.get('/api/auth/linkedin/start', (req, res) => {
    sweep();
    const cfg = getLinkedInConfig();
    const isDemo = req.query.demo === 'true' || !cfg.enabled;
    const hints = parseHints(req.query.hints);
    const role = (req.query.role === 'organizer' ? 'organizer' : 'student') as UserRole;

    if (isDemo) {
      const ticketId = randomToken(32);
      const isLoginIntent = req.query.intent === 'login';
      const users = deps.users();

      let demoEmail = (hints.email as string)?.trim().toLowerCase() || 'alex.rivera@linkedin-demo.com';
      const demoName = (hints.displayName as string)?.trim() || 'Alex Rivera';

      const existing = users.find((u) => u.profile.email.toLowerCase() === demoEmail);

      if (isLoginIntent && existing) {
        tickets.set(ticketId, { uid: existing.profile.uid, createdAt: Date.now() });
      } else {
        if (users.some((u) => u.profile.email.toLowerCase() === demoEmail)) {
          demoEmail = `alex.rivera+${Date.now().toString().slice(-4)}@linkedin-demo.com`;
        }
        const signupToken = randomToken(32);
        pendingSignups.set(signupToken, {
          sub: `demo_sub_${Date.now()}`,
          email: demoEmail,
          name: demoName,
          photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
          role,
          hints,
          createdAt: Date.now(),
        });
        tickets.set(ticketId, { signupToken, createdAt: Date.now() });
      }

      setStateCookie(res, '', false, 0);
      res.redirect(`/?li_ticket=${encodeURIComponent(ticketId)}`);
      return;
    }

    const redirectUri = resolveRedirectUri(req);
    const state = randomToken();
    pendingStates.set(state, {
      role,
      hints,
      redirectUri,
      createdAt: Date.now(),
    });

    const url = new URL(cfg.authUrl);
    url.search = new URLSearchParams({
      response_type: 'code',
      client_id: cfg.clientId,
      redirect_uri: redirectUri,
      state,
      scope: cfg.scope,
    }).toString();

    setStateCookie(res, state, redirectUri.startsWith('https://'), STATE_TTL_MS / 1000);
    res.redirect(url.toString());
  });

  app.get('/api/auth/linkedin/callback', async (req, res) => {
    sweep();
    try {
      const { code, state, error, error_description: errorDescription } = req.query as Record<string, string>;

      if (error) {
        const friendly =
          error === 'user_cancelled_login' || error === 'user_cancelled_authorize'
            ? 'LinkedIn sign-in was cancelled.'
            : `LinkedIn sign-in failed: ${clean(errorDescription || error, 200)}`;
        fail(res, friendly);
        return;
      }

      const pending = state ? pendingStates.get(state) : undefined;
      if (state) pendingStates.delete(state); // single use
      const cookieState = readCookie(req, COOKIE_NAME);
      if (!code || !state || !pending || cookieState !== state || Date.now() - pending.createdAt > STATE_TTL_MS) {
        fail(res, 'Sign-in session expired or was invalid. Please try again.');
        return;
      }

      const info = await exchangeCodeForUserInfo(code, pending.redirectUri);
      const resolved = resolveLinkedInIdentity(info, deps);

      const ticketId = randomToken(32);
      if (resolved.kind === 'login') {
        tickets.set(ticketId, { uid: resolved.profile.uid, createdAt: Date.now() });
      } else {
        const signupToken = randomToken(32);
        pendingSignups.set(signupToken, {
          sub: resolved.sub,
          email: resolved.email,
          name: resolved.name,
          photoUrl: resolved.photoUrl,
          role: pending.role,
          hints: pending.hints,
          createdAt: Date.now(),
        });
        tickets.set(ticketId, { signupToken, createdAt: Date.now() });
      }
      setStateCookie(res, '', false, 0);
      res.redirect(`/?li_ticket=${encodeURIComponent(ticketId)}`);
    } catch (err) {
      console.error('[linkedin] callback failed:', (err as Error).message);
      fail(res, (err as Error).message || 'LinkedIn sign-in failed. Please try again.');
    }
  });

  // One-time ticket -> either a logged-in profile or the details for the (pre-filled) sign-up form.
  app.post('/api/auth/linkedin/exchange', (req, res) => {
    sweep();
    const ticketId = clean((req.body as { ticket?: string })?.ticket, 200);
    const ticket = tickets.get(ticketId);
    tickets.delete(ticketId); // single use
    if (!ticket || Date.now() - ticket.createdAt > TICKET_TTL_MS) {
      res.status(400).json({ error: 'Sign-in ticket expired. Please sign in with LinkedIn again.' });
      return;
    }

    if (ticket.uid) {
      const record = deps.users().find((u) => u.profile.uid === ticket.uid);
      if (!record) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      res.json({ status: 'login', user: record.profile });
      return;
    }

    const pending = ticket.signupToken ? pendingSignups.get(ticket.signupToken) : undefined;
    if (!pending) {
      res.status(400).json({ error: 'Sign-up session expired. Please sign in with LinkedIn again.' });
      return;
    }
    res.json({
      status: 'signup',
      signupToken: ticket.signupToken,
      role: pending.role,
      linkedin: { name: pending.name, email: pending.email, photoUrl: pending.photoUrl },
      hints: pending.hints,
    });
  });

  // Finishes sign-up after the user checked / edited the pre-filled form.
  app.post('/api/auth/linkedin/complete', (req, res) => {
    sweep();
    const body = (req.body || {}) as Record<string, unknown>;
    const token = clean(body.signupToken, 200);
    const pending = pendingSignups.get(token);
    if (!pending) {
      res.status(400).json({ error: 'Sign-up session expired. Please sign in with LinkedIn again.' });
      return;
    }
    const { profile, error } = buildLinkedInProfile(pending, body);
    if (!profile) {
      res.status(400).json({ error }); // token stays valid so the user can fix the form
      return;
    }
    const users = deps.users();
    const clash = users.find((u) => u.profile.email.toLowerCase() === profile.email.toLowerCase());
    if (clash) {
      pendingSignups.delete(token);
      res.status(409).json({ error: 'An account with this email already exists. Please log in instead.' });
      return;
    }
    pendingSignups.delete(token); // single use
    // The server's password login skips the check for accounts WITHOUT a password, so LinkedIn
    // accounts get a random one nobody knows. They can only sign in through LinkedIn.
    users.push({ profile, password: `${randomToken(24)}aA1`, linkedinSub: pending.sub });
    deps.save();
    deps.persistUser(profile);
    res.status(201).json({ user: profile });
  });
}
