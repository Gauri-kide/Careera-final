import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import nlp from 'compromise';

import { supabaseServer } from './src/lib/supabaseServer.ts';

import {
  fetchRankBertInfo,
  fetchRankBertRecommendations,
  RankBertUnavailableError,
} from './src/lib/mlClient.ts';
import { registerLinkedInRoutes } from './src/lib/linkedinOAuth.ts';
import {
  scrapeAllAvailableWebsites,
  type ScrapeRunSummary,
} from './src/lib/eventScraper.ts';
import type {
  CollegeEvent,
  EventRegistration,
  InteractionType,
  ModerationStatus,
  RegistrationStatus,
  UserInteraction,
  UserProfile,
  UserRole,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_FILE_PATH = path.join(__dirname, '.careerra-db.json');


async function persistEventToFirestore(savedEvent: CollegeEvent): Promise<void> {
  try {
    

    const { data: existingData, error: fetchError } = await supabaseServer
      .from('events')
      .select('*')
      .eq('eventId', savedEvent.eventId)
      .maybeSingle();

    if (fetchError) throw fetchError;

    const cleanOrganizerId =
      savedEvent.organizerId ||
      existingData?.organizerId ||
      
      'org_admin';

    const baseEventDoc = {
      eventId: savedEvent.eventId,
      title: savedEvent.title,
      description: savedEvent.description,
      category: savedEvent.category,
      tags: savedEvent.tags || [],
      organizerId: cleanOrganizerId,
      organizerName: savedEvent.organizerName || existingData?.organizerName || 'College Organizer',
      college: savedEvent.college || existingData?.college || 'College',
      date: savedEvent.date,
      venue: savedEvent.venue,
      eligibilityBranches: savedEvent.eligibilityBranches || [],
      eligibilityYears: savedEvent.eligibilityYears || [1, 2, 3, 4],
      cgpaMin: Number(savedEvent.cgpaMin || 0),
      registrationFee: Number(savedEvent.registrationFee || 0),
      deadline: savedEvent.deadline,
      rules: savedEvent.rules || 'Standard competition rules apply.',
      moderationStatus: savedEvent.moderationStatus || existingData?.moderationStatus || 'approved',
      registeredCount: Number(savedEvent.registeredCount || 0),
      bannerUrl: savedEvent.bannerUrl || '',
      ...(savedEvent.upiId ? { upiId: savedEvent.upiId } : {}),
      updatedAt: new Date().toISOString(),
    };

    const { error } = await supabaseServer
      .from('events')
      .upsert(
        {
          ...baseEventDoc,
          createdAt: existingData?.createdAt || new Date().toISOString(),
        },
        { onConflict: 'eventId' }
      );

    if (error) throw error;

    console.log('[Supabase] Event successfully saved:', savedEvent.eventId);
  } catch (err) {
    console.error('[Supabase] Error persisting event:', err);
  }
}



async function deleteEventFromFirestore(eventId: string): Promise<void> {
  try {
   

    const { error } = await supabaseServer
      .from('events')
      .delete()
      .eq('eventId', eventId);

    if (error) throw error;

    console.log('[Supabase] Event deleted:', eventId);
  } catch (err) {
    console.error('[Supabase] Error deleting event:', err);
  }
}



async function persistRegistrationToFirestore(reg: EventRegistration): Promise<void> {
  try {
    

    const { data: existingData, error: fetchError } = await supabaseServer
      .from('registrations')
      .select('registeredAt')
      .eq('registrationId', reg.registrationId)
      .maybeSingle();

    if (fetchError) throw fetchError;

    const baseReg = {
      registrationId: reg.registrationId,
      userId: reg.userId,
      userEmail: reg.userEmail,
      userName: reg.userName,
      userPhone: reg.userPhone || '',
      userBranch: reg.userBranch,
      userCollege: reg.userCollege,
      userYear: Number(reg.userYear || 3),
      userCgpa: Number(reg.userCgpa || 8.0),
      eventId: reg.eventId,
      eventTitle: reg.eventTitle,
      eventCategory: reg.eventCategory,
      organizerId: reg.organizerId,
      status: reg.status || 'registered',
      amountPaid: Number(reg.amountPaid || 0),
      paymentStatus: reg.paymentStatus || 'free',
      transactionId: reg.transactionId || '',
      updatedAt: new Date().toISOString(),
      registeredAt: existingData?.registeredAt || new Date().toISOString(),
    };

    const { error } = await supabaseServer
      .from('registrations')
      .upsert(baseReg, { onConflict: 'registrationId' });

    if (error) throw error;

    console.log('[Supabase] Registration saved:', reg.registrationId);
  } catch (err) {
    console.error('[Supabase] Error persisting registration:', err);
  }
}



async function persistUserToFirestore(profile: UserProfile): Promise<void> {
  try {
    

    const { data: existingData, error: fetchError } = await supabaseServer
      .from('users')
      .select('organizerVerified, createdAt')
      .eq('uid', profile.uid)
      .maybeSingle();

    if (fetchError) throw fetchError;

    const isVerified = Boolean(
      profile.role === 'admin' ||
      profile.organizerVerified ||
      existingData?.organizerVerified
    );

    const baseUser = {
      uid: profile.uid,
      email: profile.email,
      displayName: profile.displayName,
      photoUrl: profile.photoUrl || '',
      role: profile.role,
      organizerVerified: isVerified,
      college: profile.college,
      branch: profile.branch,
      year: Number(profile.year || 3),
      cgpa: Number(profile.cgpa ?? 8.0),
      interests: profile.interests || ['AI/ML'],
      skills: profile.skills || ['Python'],
      pastEvents: profile.pastEvents || [],
      updatedAt: new Date().toISOString(),
      createdAt: existingData?.createdAt || new Date().toISOString(),
    };

    const { error } = await supabaseServer
      .from('users')
      .upsert(baseUser, { onConflict: 'uid' });

    if (error) throw error;

    console.log('[Supabase] User profile saved:', profile.uid);
  } catch (err) {
    console.error('[Supabase] Error persisting user:', err);
  }
}



async function deleteUserFromFirestore(uid: string): Promise<void> {
  try {
  

    const { error } = await supabaseServer
      .from('users')
      .delete()
      .eq('uid', uid);

    if (error) throw error;

    console.log('[Supabase] User deleted:', uid);
  } catch (err) {
    console.error('[Supabase] Error deleting user:', err);
  }
}



async function persistInteractionToFirestore(interaction: UserInteraction): Promise<void> {
  try {
    

    const { error } = await supabaseServer
      .from('interactions')
      .upsert(
        {
          interactionId: interaction.interactionId,
          userId: interaction.userId,
          eventId: interaction.eventId,
          type: interaction.type,
          timestamp: new Date().toISOString(),
        },
        { onConflict: 'interactionId' }
      );

    if (error) throw error;

    console.log('[Supabase] Interaction saved:', interaction.interactionId);
  } catch (err) {
    console.error('[Supabase] Error persisting interaction:', err);
  }
}


interface PersistentStore {
  users: Array<{ profile: UserProfile; password?: string; linkedinSub?: string }>;
  events: CollegeEvent[];
  registrations: EventRegistration[];
  interactions: UserInteraction[];
}

const DEFAULT_PLATFORM_USERS: Array<{ profile: UserProfile; password?: string }> = [
  
   
  {
    profile: {
      uid: 'usr_platform_admin',
      email: 'admin@careerra.edu',
      displayName: 'Platform Administrator',
      photoUrl: '',
      role: 'admin',
      organizerVerified: true,
      college: 'Careerra Governance Board',
      branch: 'Computer Science (CSE)',
      year: 4,
      cgpa: 9.5,
      interests: ['AI/ML', 'Web Dev', 'Cyber Security', 'Robotics', 'Design', 'Cultural'],
      skills: ['Platform Governance', 'Security Auditing', 'Event Moderation'],
      pastEvents: [],
      createdAt: '2026-10-01T00:00:00.000Z',
      updatedAt: '2026-10-01T00:00:00.000Z',
    },
    password: 'Admin@123',
  },
  
];

const DEFAULT_INITIAL_EVENTS: CollegeEvent[] = [];

const DUMMY_EVENT_IDS = [
  'evt_intercollege_aiml_2026',
  'evt_intercollege_webdev_2026',
  'evt_intercollege_robotics_2026',
  'evt_intercollege_cultural_bands',
  'evt_intercollege_cultural_dance',
  'evt_intercollege_workshop_pytorch',
  'evt_intercollege_guest_pronite',
  'evt_ai_neurahack_2026',
  'evt_ai_cv_workshop',
  'evt_ai_rag_bootcamp',
  'evt_web_cloudnative_fest',
  'evt_web_fullstack_sprint',
  'evt_sec_zeroday_ctf',
  'evt_sec_cloudsec_summit',
  'evt_rob_autonav_challenge',
  'evt_rob_mechatronics_symp',
  'evt_des_ux_designathon',
  'evt_des_typo_spatial',
  'evt_cul_confluence_fest',
  'evt_cul_acoustic_night',
  'evt_ai_pending_quantum',
  'evt_1791792745626',
];

const DUMMY_USER_EMAILS = [
  'organizer@iitb.ac.in',
  'arjun.mehta@iitb.ac.in',
  'sanket.ghrc@gmail.com',
  'priya.ghrc@gmail.com',
  'ananya.pce@gmail.com',
  'vijay@gmail.com',
  'tushar@gmail.com',
  'raju@gmail.com',
];

function loadStore(): PersistentStore {
  let store: PersistentStore = {
    users: [],
    events: [],
    registrations: [],
    interactions: [],
  };

  try {
    if (fs.existsSync(DB_FILE_PATH)) {
      const raw = fs.readFileSync(DB_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistentStore>;
      store = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        events: Array.isArray(parsed.events) ? parsed.events : [],
        registrations: Array.isArray(parsed.registrations) ? parsed.registrations : [],
        interactions: Array.isArray(parsed.interactions) ? parsed.interactions : [],
      };
    }
  } catch (err) {
    console.error('Error loading persistent store:', err);
  }

  let modified = false;

  // Purge any dummy events, dummy users, dummy registrations
  const prevEventsLen = store.events.length;
  store.events = store.events.filter(
    (e) => !DUMMY_EVENT_IDS.includes(e.eventId) && !e.eventId.startsWith('evt_intercollege_')
  );
  if (store.events.length !== prevEventsLen) modified = true;

  const prevUsersLen = store.users.length;

store.users = store.users.filter(
  (u) =>
    !DUMMY_USER_EMAILS.includes(u.profile.email.toLowerCase()) &&
    !u.profile.uid.startsWith('usr_student_') &&
    !u.profile.uid.startsWith('usr_organizer_') &&
    ![
      'usr_krishna_admin',
      'usr_chief_admin',
      'usr_anurag_admin',
    ].includes(u.profile.uid)
);

if (store.users.length !== prevUsersLen) modified = true;

  const prevRegsLen = store.registrations.length;
  store.registrations = store.registrations.filter(
    (r) =>
      !DUMMY_EVENT_IDS.includes(r.eventId) &&
      !DUMMY_USER_EMAILS.includes(r.userEmail.toLowerCase())
  );
  if (store.registrations.length !== prevRegsLen) modified = true;

  const prevInterLen = store.interactions.length;
  store.interactions = store.interactions.filter(
    (i) => !DUMMY_EVENT_IDS.includes(i.eventId)
  );
  if (store.interactions.length !== prevInterLen) modified = true;

  for (const defUser of DEFAULT_PLATFORM_USERS) {
    const existing = store.users.find(
      (u) => u.profile.email.toLowerCase() === defUser.profile.email.toLowerCase()
    );
    if (!existing) {
      store.users.push({
        profile: { ...defUser.profile },
        password: defUser.password,
      });
      modified = true;
    } else if (defUser.profile.email.toLowerCase() === 'krishnasayam943@gmail.com' && existing.password !== '123456@943') {
      existing.password = '123456@943';
      modified = true;
    }
  }

  for (const defEvt of DEFAULT_INITIAL_EVENTS) {
    if (!store.events.some((e) => e.eventId === defEvt.eventId)) {
      store.events.push({ ...defEvt });
      modified = true;
    }
  }

  if (modified) {
    saveStore(store);
  }

  return store;
}

function saveStore(store: PersistentStore): void {
  try {
    fs.writeFileSync(DB_FILE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving persistent store:', err);
  }
}

/**
 * Extracts normalized noun phrases, technical terms, and topic keywords using `compromise`
 */
function extractKeywordsWithCompromise(text: string, tags: string[] = []): string[] {
  const doc = nlp(text);
  const nouns = doc.nouns().out('array') as string[];
  const topics = doc.topics().out('array') as string[];

  const combined = [...tags, ...topics, ...nouns];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of combined) {
    const cleaned = raw
      .replace(/[^a-zA-Z0-9+#.\-\s]/g, '')
      .trim();
    const lower = cleaned.toLowerCase();
    if (cleaned.length >= 2 && cleaned.length <= 32 && !seen.has(lower)) {
      seen.add(lower);
      result.push(cleaned);
    }
    if (result.length >= 8) break;
  }
  return result;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '5mb' }));

  // "Continue with LinkedIn" (OpenID Connect): /api/auth/linkedin/{config,start,callback,exchange,complete}
  registerLinkedInRoutes(app, {
    users: () => store.users,
    save: () => saveStore(store),
    persistUser: (profile) => persistUserToFirestore(profile),
  });

  const store = loadStore();

  // =========================================================================
  // 1. Platform State Sync Endpoint (Real Events, Users, Registrations from Firestore)
  // =========================================================================

app.get('/api/state', async (_req, res) => {
  try {
    

    // Read events from Supabase
    const { data: fsEventsData, error: eventsError } = await supabaseServer
      .from('events')
      .select('*');

    if (eventsError) throw eventsError;

    const fsEvents: CollegeEvent[] = (fsEventsData || []).filter((e) =>
      !DUMMY_EVENT_IDS.includes(e.eventId) &&
      !e.eventId?.startsWith('evt_intercollege_')
    );

    // Read registrations from Supabase
    const { data: fsRegsData, error: regsError } = await supabaseServer
      .from('registrations')
      .select('*');

    if (regsError) throw regsError;

    const fsRegs: EventRegistration[] = (fsRegsData || []).filter((r) =>
      !DUMMY_EVENT_IDS.includes(r.eventId) &&
      !r.eventId?.startsWith('evt_intercollege_')
    );

    // Read users from Supabase
    const { data: fsUsersData, error: usersError } = await supabaseServer
      .from('users')
      .select('*');

    if (usersError) throw usersError;

    const fsUsers: UserProfile[] = (fsUsersData || []).filter((u) =>
      !DUMMY_USER_EMAILS.includes((u.email || '').toLowerCase())
    );

    // Merge Supabase events with locally saved events
    const eventMap = new Map<string, CollegeEvent>();
    store.events.forEach((e) => eventMap.set(e.eventId, e));
    fsEvents.forEach((e) => eventMap.set(e.eventId, e));
    store.events = Array.from(eventMap.values());

    // Merge Supabase registrations with local registrations
    const regMap = new Map<string, EventRegistration>();
    store.registrations.forEach((r) => regMap.set(r.registrationId, r));
    fsRegs.forEach((r) => regMap.set(r.registrationId, r));
    store.registrations = Array.from(regMap.values());

    // Synchronize users
    for (const fsu of fsUsers) {
      const ex = store.users.find(
        (u) =>
          u.profile.email.toLowerCase() === (fsu.email || '').toLowerCase() ||
          (u.profile.uid && fsu.uid && u.profile.uid === fsu.uid)
      );

      if (!ex) {
        store.users.push({ profile: fsu });
      } else {
        const isVerified = Boolean(
          fsu.role === 'admin' ||
          ex.profile.role === 'admin' ||
          ex.profile.organizerVerified ||
          fsu.organizerVerified
        );

        ex.profile = {
          ...fsu,
          role: ex.profile.role === 'admin' ? 'admin' : fsu.role,
          organizerVerified: isVerified,
        };

        if (isVerified && !fsu.organizerVerified) {
          persistUserToFirestore(ex.profile);
        }
      }
    }

    res.json({
      users: store.users.map((u) => u.profile),
      events: store.events,
      registrations: store.registrations,
      interactions: store.interactions,
    });

  } catch (err) {
    console.warn('[Supabase Backend] /api/state fallback to local store:', err);

    res.json({
      users: store.users.map((u) => u.profile),
      events: store.events,
      registrations: store.registrations,
      interactions: store.interactions,
    });
  }
});


  // =========================================================================
  // 2. Authentication & User Management Endpoints
  // =========================================================================
  app.post('/api/auth/signup', (req, res) => {
    try {
      const {
        uid,
        email,
        password,
        displayName,
        photoUrl = '',
        role = 'student',
        college = '',
        branch = 'Computer Science (CSE)',
        year = 3,
        cgpa = 8.0,
        interests = [],
        skills = [],
      } = req.body as Partial<UserProfile> & { password?: string };

      const cleanEmail = String(email || '')
        .trim()
        .toLowerCase();
      if (
        !cleanEmail ||
        cleanEmail.length < 5 ||
        cleanEmail.length > 254 ||
        !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanEmail)
      ) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }

      const rawPassword = String(password || '');
      if (rawPassword.length < 6 || rawPassword.length > 128) {
        res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
        return;
      }
      if (!/[a-zA-Z]/.test(rawPassword) || !/[0-9]/.test(rawPassword)) {
        res.status(400).json({
          error: 'Password must contain at least one letter and one number.',
        });
        return;
      }

      const cleanName = String(displayName || '').trim();
      if (cleanName.length < 2 || cleanName.length > 100 || !/[a-zA-Z]{2,}/.test(cleanName)) {
        res.status(400).json({
          error: 'Full name must be between 2 and 100 characters and include letters.',
        });
        return;
      }

      const masterAdminKey = String((req.body as Record<string, unknown>).masterAdminKey || '').trim();
      const isAdminRegistration =
        role === 'admin' &&
        (masterAdminKey === 'Admin@123' ||
          cleanEmail === 'admin@careerra.edu' ||
          cleanEmail === 'krishnasayam943@gmail.com' ||
          cleanEmail === 'namitsvinode@gmail.com');

      const cleanCollege = String(
        college || (isAdminRegistration ? 'Careerra Platform Governance Board' : '')
      ).trim();

      if (cleanCollege.length < 2 || cleanCollege.length > 150) {
        res.status(400).json({
          error: 'College or institution name must be between 2 and 150 characters.',
        });
        return;
      }

      const numYear = Number(year || (isAdminRegistration ? 4 : 3));
      if (Number.isNaN(numYear) || !Number.isInteger(numYear) || numYear < 1 || numYear > 6) {
        res.status(400).json({ error: 'Study year must be between 1 and 6.' });
        return;
      }

      const numCgpa = Number(cgpa || (isAdminRegistration ? 9.8 : 8.0));
      if (Number.isNaN(numCgpa) || numCgpa < 0 || numCgpa > 10) {
        res.status(400).json({ error: 'CGPA must be between 0.0 and 10.0.' });
        return;
      }

      const effectiveInterests =
        Array.isArray(interests) && interests.length > 0
          ? interests
          : isAdminRegistration
          ? ['AI/ML', 'Web Dev', 'Cyber Security', 'Robotics', 'Design', 'Cultural']
          : [];

      if (effectiveInterests.length === 0) {
        res.status(400).json({ error: 'Select at least one preferred event category.' });
        return;
      }

      const effectiveSkills =
        Array.isArray(skills) && skills.length > 0
          ? skills
          : isAdminRegistration
          ? ['Platform Governance', 'Event Moderation', 'Security Auditing']
          : [];

      if (effectiveSkills.length === 0) {
        res.status(400).json({ error: 'Provide at least one technical or creative skill.' });
        return;
      }

      const existing = store.users.find(
        (u) => u.profile.email.toLowerCase() === cleanEmail
      );
      if (existing) {
        if (isAdminRegistration) {
          existing.profile.role = 'admin';
          existing.profile.organizerVerified = true;
          existing.profile.displayName = cleanName || existing.profile.displayName;
          existing.profile.updatedAt = new Date().toISOString();
          existing.password = rawPassword;
          saveStore(store);
          res.json({ user: existing.profile, updated: true });
          return;
        }
        res.status(409).json({
          error: 'An account with this email already exists. Please log in instead.',
        });
        return;
      }

      const validRole: UserRole =
        isAdminRegistration ||
        cleanEmail === 'namitsvinode@gmail.com' ||
        cleanEmail === 'krishnasayam943@gmail.com' ||
        cleanEmail === 'admin@careerra.edu'
          ? 'admin'
          : role === 'organizer'
          ? 'organizer'
          : 'student';

      const cleanPhotoUrl = String(photoUrl || '').trim().slice(0, 200000);
      const isBootstrapAdminEmail =
        validRole === 'admin' ||
        cleanEmail === 'namitsvinode@gmail.com' ||
        cleanEmail === 'krishnasayam943@gmail.com' ||
        cleanEmail === 'admin@careerra.edu';

      const newProfile: UserProfile = {
        uid:
          uid && /^[a-zA-Z0-9_\-]+$/.test(uid)
            ? uid
            : `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        email: cleanEmail,
        displayName: cleanName,
        photoUrl: cleanPhotoUrl,
        role: validRole,
        organizerVerified: isBootstrapAdminEmail ? true : false,
        college: cleanCollege,
        branch: String(branch || (isAdminRegistration ? 'Governance & Operations' : 'Computer Science (CSE)')).trim().slice(0, 80),
        year: numYear,
        cgpa: Number(numCgpa.toFixed(2)),
        interests: effectiveInterests.slice(0, 15),
        skills: effectiveSkills.slice(0, 20),
        pastEvents: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      store.users.push({
        profile: newProfile,
        password: rawPassword,
      });
      saveStore(store);
      persistUserToFirestore(newProfile);

      res.status(201).json({ user: newProfile });
    } catch (error) {
      console.error('Signup error:', error);
      res.status(500).json({ error: 'Failed to create user account.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const { email, password } = req.body as { email?: string; password?: string };
      const cleanEmail = String(email || '')
        .trim()
        .toLowerCase();

      if (!cleanEmail || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (!password || String(password).length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }

      // Check for Master Bootstrap Admin credentials
      if (cleanEmail === 'admin@careerra.edu' && password === 'Admin@123') {
        res.json({
          requiresAdminProfileSetup: true,
          message:
            'Master Admin Key verified (admin@careerra.edu). Please create your administrator profile.',
        });
        return;
      }

      let record = store.users.find(
        (u) => u.profile.email.toLowerCase() === cleanEmail
      );

      // Auto-restore predefined admin accounts if missing from store
      if (!record) {
        const defaultUser = DEFAULT_PLATFORM_USERS.find(
          (u) => u.profile.email.toLowerCase() === cleanEmail
        );
        if (defaultUser) {
          store.users.push(defaultUser);
          saveStore(store);
          persistUserToFirestore(defaultUser.profile);
          record = defaultUser;
        }
      }

      if (!record) {
        res.status(401).json({
          error: 'No account found with that email address. Please sign up first.',
        });
        return;
      }

      if (record.password && record.password !== password) {
        const isKrishnaAdmin =
          cleanEmail === 'krishnasayam943@gmail.com' &&
          (password === '123456@943' || password === 'Admin@123');
        if (!isKrishnaAdmin) {
          res.status(401).json({
            error: 'Invalid password. Please verify your credentials and try again.',
          });
          return;
        }
      }

      res.json({ user: record.profile });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Failed to authenticate user.' });
    }
  });

  // Sync Firebase Google Auth or Profile Updates
  app.post('/api/auth/sync-profile', (req, res) => {
    try {
      const incoming = req.body as UserProfile;
      if (!incoming || !incoming.uid || !incoming.email) {
        res.status(400).json({ error: 'Invalid user profile payload.' });
        return;
      }

      const idx = store.users.findIndex(
        (u) =>
          u.profile.uid === incoming.uid ||
          u.profile.email.toLowerCase() === incoming.email.toLowerCase()
      );

      if (idx >= 0) {
        const existingProfile = store.users[idx].profile;
        const preservedRole: UserRole =
          existingProfile.role === 'admin' ? 'admin' : incoming.role || existingProfile.role;
        const preservedVerified = Boolean(
          existingProfile.role === 'admin' ||
          incoming.role === 'admin' ||
          existingProfile.organizerVerified ||
          incoming.organizerVerified
        );

        store.users[idx].profile = {
          ...existingProfile,
          ...incoming,
          role: preservedRole,
          organizerVerified: preservedVerified,
          updatedAt: new Date().toISOString(),
        };
        saveStore(store);
        persistUserToFirestore(store.users[idx].profile);
        res.json({ user: store.users[idx].profile });
      } else {
        const created: UserProfile = {
          ...incoming,
          organizerVerified: Boolean(incoming.role === 'admin' || incoming.organizerVerified),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        store.users.push({ profile: created });
        saveStore(store);
        persistUserToFirestore(created);
        res.status(201).json({ user: created });
      }
    } catch (error) {
      console.error('Sync profile error:', error);
      res.status(500).json({ error: 'Failed to sync user profile.' });
    }
  });

  // Update User Profile or Role
  app.patch('/api/users/:uid', (req, res) => {
    const { uid } = req.params;
    const updates = req.body as Partial<UserProfile>;
    const record = store.users.find((u) => u.profile.uid === uid);
    if (!record) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const updatedVerified =
      updates.organizerVerified !== undefined
        ? Boolean(updates.organizerVerified)
        : Boolean(record.profile.organizerVerified);

    record.profile = {
      ...record.profile,
      ...updates,
      organizerVerified:
        record.profile.role === 'admin' || updates.role === 'admin'
          ? true
          : updatedVerified,
      uid: record.profile.uid,
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    persistUserToFirestore(record.profile);
    res.json({ user: record.profile });
  });

  // Delete User Account (Student/Organizer)
  app.delete('/api/users/:uid', (req, res) => {
    const { uid } = req.params;
    const initialLen = store.users.length;
    store.users = store.users.filter((u) => u.profile.uid !== uid);
    store.registrations = store.registrations.filter((r) => r.userId !== uid);
    store.interactions = store.interactions.filter((i) => i.userId !== uid);
    if (store.users.length !== initialLen) {
      saveStore(store);
      deleteUserFromFirestore(uid);
      res.json({ success: true, deletedUid: uid });
    } else {
      res.status(404).json({ error: 'User not found.' });
    }
  });

  // Admin Create Student Endpoint (matching college name)
  app.post('/api/admin/students', (req, res) => {
    try {
      const {
        email,
        password = 'Student@123',
        displayName,
        college,
        branch = 'Computer Science (CSE)',
        year = 3,
        cgpa = 8.0,
        interests = ['AI/ML', 'Web Dev'],
        skills = ['Python', 'Problem Solving'],
      } = req.body as Partial<UserProfile> & { password?: string };

      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid student email address.' });
        return;
      }
      const cleanName = String(displayName || '').trim();
      if (cleanName.length < 2) {
        res.status(400).json({ error: 'Student full name must be at least 2 characters.' });
        return;
      }
      const cleanCollege = String(college || '').trim();
      if (!cleanCollege) {
        res.status(400).json({ error: 'College name is required.' });
        return;
      }

      const existing = store.users.find((u) => u.profile.email.toLowerCase() === cleanEmail);
      if (existing) {
        res.status(409).json({ error: 'A user account with this email already exists.' });
        return;
      }

      const newStudent: UserProfile = {
        uid: `usr_stu_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        email: cleanEmail,
        displayName: cleanName,
        photoUrl: '',
        role: 'student',
        organizerVerified: false,
        college: cleanCollege,
        branch: String(branch || 'Computer Science (CSE)').trim(),
        year: Math.min(6, Math.max(1, Number(year) || 3)),
        cgpa: Math.min(10, Math.max(0, Number(Number(cgpa || 8.0).toFixed(2)))),
        interests: Array.isArray(interests) && interests.length > 0 ? interests : ['AI/ML', 'Web Dev'],
        skills: Array.isArray(skills) && skills.length > 0 ? skills : ['Python', 'Problem Solving'],
        pastEvents: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      store.users.push({
        profile: newStudent,
        password: String(password || 'Student@123'),
      });
      saveStore(store);
      persistUserToFirestore(newStudent);
      res.status(201).json({ user: newStudent });
    } catch (err) {
      console.error('Error creating student account:', err);
      res.status(500).json({ error: 'Failed to create student account.' });
    }
  });

  // =========================================================================
  // 3. Event Creation, Editing, Moderation & Deletion Endpoints
  // =========================================================================
  app.post('/api/events', (req, res) => {
    try {
      const eventData = req.body as CollegeEvent;
      if (!eventData || !eventData.title) {
        res.status(400).json({ error: 'Event title is required.' });
        return;
      }

      const eventId =
        eventData.eventId && /^[a-zA-Z0-9_\-]+$/.test(eventData.eventId)
          ? eventData.eventId
          : `evt_${Date.now()}`;

      const existingIdx = store.events.findIndex((e) => e.eventId === eventId);
      const cleanBannerUrl = String(eventData.bannerUrl || '').trim().slice(0, 350000);
      const cleanUpiId = eventData.upiId ? String(eventData.upiId).trim().slice(0, 80) : undefined;
      const savedEvent: CollegeEvent = {
        ...eventData,
        eventId,
        bannerUrl: cleanBannerUrl,
        upiId: cleanUpiId,
        moderationStatus: eventData.moderationStatus || 'approved',
        registeredCount:
          existingIdx >= 0
            ? store.events[existingIdx].registeredCount
            : Number(eventData.registeredCount || 0),
        createdAt:
          existingIdx >= 0
            ? store.events[existingIdx].createdAt
            : new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      if (existingIdx >= 0) {
        store.events[existingIdx] = savedEvent;
      } else {
        store.events.unshift(savedEvent);
      }
      saveStore(store);
      persistEventToFirestore(savedEvent);
      res.status(201).json({ event: savedEvent });
    } catch (error) {
      console.error('Save event error:', error);
      res.status(500).json({ error: 'Failed to save event.' });
    }
  });

  app.patch('/api/events/:eventId/moderation', (req, res) => {
    const { eventId } = req.params;
    const { moderationStatus } = req.body as { moderationStatus?: ModerationStatus };
    const evt = store.events.find((e) => e.eventId === eventId);
    if (!evt || !moderationStatus) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    evt.moderationStatus = moderationStatus;
    evt.updatedAt = new Date().toISOString();
    saveStore(store);
    persistEventToFirestore(evt);
    res.json({ event: evt });
  });

  app.delete('/api/events/:eventId', (req, res) => {
    const { eventId } = req.params;
    store.events = store.events.filter((e) => e.eventId !== eventId);
    store.registrations = store.registrations.filter((r) => r.eventId !== eventId);
    store.interactions = store.interactions.filter((i) => i.eventId !== eventId);
    saveStore(store);
    deleteEventFromFirestore(eventId);
    res.json({ deleted: eventId });
  });

  // =========================================================================
  // 4. Student Registration & Attendance Endpoints
  // =========================================================================
  app.post('/api/registrations', (req, res) => {
    try {
      const regInput = req.body as EventRegistration;
      if (!regInput || !regInput.userId || !regInput.eventId) {
        res.status(400).json({ error: 'Invalid registration payload.' });
        return;
      }

      const registrationId =
        regInput.registrationId || `${regInput.userId}_${regInput.eventId}`;

      const existingIdx = store.registrations.findIndex(
        (r) => r.registrationId === registrationId
      );

      if (
        existingIdx >= 0 &&
        store.registrations[existingIdx].status === 'registered'
      ) {
        res.json({ registration: store.registrations[existingIdx] });
        return;
      }

      const savedReg: EventRegistration = {
        ...regInput,
        registrationId,
        status: 'registered',
        registeredAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      if (existingIdx >= 0) {
        store.registrations[existingIdx] = savedReg;
      } else {
        store.registrations.unshift(savedReg);
      }

      // Increment event registeredCount
      const evt = store.events.find((e) => e.eventId === regInput.eventId);
      if (evt) {
        evt.registeredCount = (evt.registeredCount || 0) + 1;
        persistEventToFirestore(evt);
      }

      // Update student's pastEvents category history
      const usr = store.users.find((u) => u.profile.uid === regInput.userId);
      if (usr && !usr.profile.pastEvents.includes(regInput.eventCategory)) {
        usr.profile.pastEvents.push(regInput.eventCategory);
        persistUserToFirestore(usr.profile);
      }

      saveStore(store);
      persistRegistrationToFirestore(savedReg);
      res.status(201).json({ registration: savedReg, event: evt });
    } catch (error) {
      console.error('Registration error:', error);
      res.status(500).json({ error: 'Failed to complete registration.' });
    }
  });

  app.patch('/api/registrations/:registrationId', (req, res) => {
    const { registrationId } = req.params;
    const { status, paymentStatus } = req.body as {
      status?: RegistrationStatus;
      paymentStatus?: 'paid' | 'free';
    };
    const reg = store.registrations.find((r) => r.registrationId === registrationId);
    if (!reg) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }

    if (status) {
      const previousStatus = reg.status;
      reg.status = status;
      if (previousStatus === 'registered' && status === 'cancelled') {
        const evt = store.events.find((e) => e.eventId === reg.eventId);
        if (evt) {
          evt.registeredCount = Math.max(0, (evt.registeredCount || 1) - 1);
          persistEventToFirestore(evt);
        }
      }
    }
    if (paymentStatus) {
      reg.paymentStatus = paymentStatus;
    }
    reg.updatedAt = new Date().toISOString();

    saveStore(store);
    persistRegistrationToFirestore(reg);
    res.json({ registration: reg });
  });

  // =========================================================================
  // 5. Interaction Tracking Endpoint
  // =========================================================================
  app.post('/api/interactions', (req, res) => {
    const { userId, eventId, type } = req.body as {
      userId?: string;
      eventId?: string;
      type?: InteractionType;
    };
    if (!userId || !eventId || !type) {
      res.status(400).json({ error: 'Missing interaction fields.' });
      return;
    }

    const interaction: UserInteraction = {
      interactionId: `int_${userId}_${eventId}_${Date.now()}`,
      userId,
      eventId,
      type,
      timestamp: new Date().toISOString(),
    };
    store.interactions.unshift(interaction);
    if (store.interactions.length > 500) {
      store.interactions = store.interactions.slice(0, 500);
    }
    saveStore(store);
    persistInteractionToFirestore(interaction);
    res.status(201).json({ interaction });
  });

  // =========================================================================
  // 6. RankBERT Recommendation Endpoint
  //    The ONLY ranking algorithm: BERT cross-encoder served by the Python service
  //    (ml_pipeline/7_deployment.py). No other algorithm / fallback is used.
  // =========================================================================
  app.post('/api/recommendations', async (req, res) => {
    try {
      const { student, events, topN = 10, registeredEventIds: bodyRegIds } = req.body as {
        student?: UserProfile;
        events?: CollegeEvent[];
        topN?: number;
        registeredEventIds?: string[];
      };

      if (!student) {
        res.json({ recommendations: [] });
        return;
      }

      const sourceEvents = Array.isArray(events) ? events : store.events;
      const approvedEvents = sourceEvents.filter((e) => e.moderationStatus === 'approved');

      if (approvedEvents.length === 0) {
        res.json({ studentUid: student.uid, engine: 'rankbert', totalEvaluated: 0, recommendations: [] });
        return;
      }

      // Events this student already registered for -> part of the RankBERT query ("Attended: ...")
      const registeredEventIds = Array.from(
        new Set([
          ...(Array.isArray(bodyRegIds) ? bodyRegIds : []),
          ...store.registrations
            .filter((r) => r.userId === student.uid && r.status !== 'cancelled')
            .map((r) => r.eventId),
        ])
      );

      const ml = await fetchRankBertRecommendations(student, approvedEvents, topN, registeredEventIds);
      res.json({ studentUid: student.uid, ...ml });
    } catch (error) {
      if (error instanceof RankBertUnavailableError) {
        console.warn(`[rankbert] ${error.message}`);
        res.status(503).json({ error: 'rankbert_unavailable', message: error.message });
        return;
      }
      console.error('Error computing recommendations:', error);
      res.status(500).json({ error: 'Failed to compute recommendations' });
    }
  });

  // RankBERT model status + latest evaluation scores (models/metrics.json, shown on the website)
  app.get('/api/rankbert/info', async (_req, res) => {
    res.json(await fetchRankBertInfo());
  });

  // Evaluation scores only (NDCG, Precision@K, Recall@K, MAP, MRR, ...) written by evaluate_rankbert.py
  app.get('/api/rankbert/metrics', async (_req, res) => {
    const info = await fetchRankBertInfo();
    if (!info.online) {
      res.status(503).json({ error: 'rankbert_unavailable', message: 'RankBERT service is offline' });
      return;
    }
    if (!info.evaluation) {
      res.status(404).json({ error: 'metrics_missing', message: 'Run `python ml_pipeline/evaluate_rankbert.py` first' });
      return;
    }
    res.json(info.evaluation);
  });

  // =========================================================================
  // 7. NLP Keyword & Tag Extraction Endpoint for Event Organizers
  // =========================================================================
  app.post('/api/nlp/extract-tags', (req, res) => {
    try {
      const { title = '', description = '', category = '' } = req.body as {
        title?: string;
        description?: string;
        category?: string;
      };

      const extracted = extractKeywordsWithCompromise(
        `${title}. ${description}`,
        category ? [category] : []
      );

      res.json({
        tags: extracted.slice(0, 8),
      });
    } catch (error) {
      console.error('Error extracting tags:', error);
      res.status(500).json({ error: 'Failed to extract NLP keywords' });
    }
  });

  // =========================================================================
  // 8. Automatic Multi-Website College Event Web Scraper
  //    Fetches events from all available college/student event websites,
  //    stores them directly into Supabase + local store, ready for RankBERT.
  // =========================================================================
  let lastScrapeSummary: ScrapeRunSummary | null = null;
  let isScrapeRunning = false;

  async function runCollegeEventScrape(): Promise<ScrapeRunSummary> {
    if (isScrapeRunning && lastScrapeSummary) {
      return lastScrapeSummary;
    }
    isScrapeRunning = true;
    try {
      const { events: scrapedEvents, sources, durationMs } = await scrapeAllAvailableWebsites();
      let addedCount = 0;
      let updatedCount = 0;

      for (const scraped of scrapedEvents) {
        const idx = store.events.findIndex((e) => e.eventId === scraped.eventId);
        if (idx >= 0) {
          const existing = store.events[idx];
          store.events[idx] = {
            ...scraped,
            registeredCount: existing.registeredCount,
            createdAt: existing.createdAt,
            updatedAt: new Date().toISOString(),
          };
          updatedCount += 1;
          await persistEventToFirestore(store.events[idx]);
        } else {
          store.events.unshift(scraped);
          addedCount += 1;
          await persistEventToFirestore(scraped);
        }
      }

      if (addedCount > 0 || updatedCount > 0) {
        saveStore(store);
      }

      lastScrapeSummary = {
        ranAt: new Date().toISOString(),
        durationMs,
        totalFetched: scrapedEvents.length,
        addedCount,
        updatedCount,
        sources,
      };
      console.log(
        `[WebScraper] Completed in ${durationMs}ms: ${scrapedEvents.length} fetched (${addedCount} new, ${updatedCount} updated)`
      );
      return lastScrapeSummary;
    } finally {
      isScrapeRunning = false;
    }
  }

  app.get('/api/scraper/status', (_req, res) => {
    const scrapedEventCount = store.events.filter((e) => e.eventId.startsWith('scraped_')).length;
    res.json({
      running: isScrapeRunning,
      scrapedEventCount,
      lastRun: lastScrapeSummary,
    });
  });

  app.post('/api/scraper/run', async (_req, res) => {
    try {
      const summary = await runCollegeEventScrape();
      res.json(summary);
    } catch (error) {
      console.error('[WebScraper] Manual run failed:', error);
      res.status(500).json({ error: 'Failed to scrape college event websites.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Careerra server running on http://0.0.0.0:${PORT}`);
    if (process.env.SCRAPE_ON_BOOT !== 'false') {
      setTimeout(() => {
        runCollegeEventScrape().catch((err) =>
          console.warn('[WebScraper] Initial background sync notice:', err)
        );
      }, 4000);
      setInterval(() => {
        runCollegeEventScrape().catch((err) =>
          console.warn('[WebScraper] Periodic sync notice:', err)
        );
      }, 6 * 60 * 60 * 1000);
    }
  });
}

startServer();
