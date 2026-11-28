/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */


import RankBertBreakdown from './components/RankBertBreakdown';
import { LinkedInPrefill, consumeLinkedInRedirect } from './lib/linkedinClient';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Search,
  ArrowUpRight,
  CheckCircle2,
  SlidersHorizontal,
  LogIn,
  LogOut,
  UserPlus,
  Plus,
  X,
  AlertCircle,
  ShieldCheck,
  Zap,
  KeyRound,
  Sparkles,
  Calendar,
  MapPin,
  Music,
  Code,
  Trophy,
  Users,
  Award,
  Flame,
  Ticket,
  HelpCircle,
  Clock,
  Compass,
  ChevronDown,
  ChevronUp,
  ChevronRight,
} from 'lucide-react';
import {
  auth,
  db,
  createOrUpdateEventInFirestore,
  deleteEventInFirestore,
  handleFirestoreError,
  isPlatformAdminEmail,
  logInteractionInFirestore,
  logOutUser,
  moderateEventInFirestore,
  purgeLegacyDemoDataFromFirestore,
  registerStudentForEventInFirestore,
  seedInitialEventsIfEmptyInFirestore,
  signInWithGoogle,
  tryFirebaseEmailLogin,
  syncUserProfileToFirestore,
  updateRegistrationStatusInFirestore,
  updateStudentProfileInFirestore,
  updateUserProfileInFirestore,
  deleteUserInFirestore,
  updateUserRoleInFirestore,
  verifyOrganizerInFirestore,
} from './firebase';
import {
  ACADEMIC_BRANCHES,
  EVENT_CATEGORIES,
  LEGACY_DEMO_EVENT_IDS,
  LEGACY_DEMO_USER_IDS,
} from './data/seedData';
import {
  CollegeEvent,
  EventCategory,
  EventRegistration,
  InteractionType,
  ModerationStatus,
  OperationType,
  RecommendationItem,
  RankBertRecommendationResponse,
  RegistrationStatus,
  UserInteraction,
  UserProfile,
  UserRole,
  HomepageSectionVisibility,
  DEFAULT_SECTION_VISIBILITY,
} from './types';
import { CareerraLogo } from './components/CareerraLogo';
import {
  EventMedia,
  HERO_BANNER_SRC,
  AI_ROBOTICS_IMG,
  DESIGN_CULTURAL_IMG,
} from './components/EventMedia';
import { EventDetailModal } from './components/EventDetailModal';
import {
  EventRegistrationModal,
  ConfirmedRegistrationInput,
} from './components/EventRegistrationModal';
import { OrganizerDashboard } from './components/OrganizerDashboard';
import { AdminPanel } from './components/AdminPanel';
import { EventCalendarView, CalendarDisplayMode } from './components/EventCalendarView';
import { AuthModal, AuthModalMode } from './components/AuthModal';
import { ProfilePhotoControl, UserAvatar } from './components/ProfilePhotoControl';
import {
  validateBranch,
  validateCgpa,
  validateCollegeName,
  validateDisplayName,
  validateInterests,
  validatePhotoUrl,
  validateSingleSkill,
  validateStudyYear,
} from './lib/validation';

type NavTab = 'home' | 'events' | 'recommendations' | 'dashboard' | 'profile';

const SESSION_STORAGE_KEY = 'careerra_active_user_v1';

const DEFAULT_GUEST_PROFILE: UserProfile = {
  uid: 'guest_profile',
  email: '',
  displayName: 'Guest Student',
  role: 'student',
  college: 'Your Institution',
  branch: 'Computer Science (CSE)',
  year: 3,
  cgpa: 8.0,
  interests: ['AI/ML', 'Web Dev', 'Cyber Security', 'Cultural', 'Robotics', 'Design'],
  skills: ['Python', 'JavaScript', 'React'],
  pastEvents: [],
};

function ensureValidUserProfile(profile: UserProfile | null | undefined): UserProfile | null {
  if (!profile) return null;
  return {
    ...profile,
    interests: Array.isArray(profile.interests) && profile.interests.length > 0
      ? profile.interests
      : ['AI/ML', 'Web Dev', 'Robotics', 'Cultural'],
    skills: Array.isArray(profile.skills) && profile.skills.length > 0
      ? profile.skills
      : ['Python', 'Problem Solving'],
    pastEvents: Array.isArray(profile.pastEvents) ? profile.pastEvents : [],
    branch: profile.branch || 'Computer Science (CSE)',
    year: Number(profile.year) || 3,
    cgpa: Number(profile.cgpa ?? 8.0),
    role: profile.role || 'organizer',
    organizerVerified: Boolean(profile.organizerVerified || profile.role === 'admin'),
  };
}

export default function App() {
  // Authenticated User State (Restored from localStorage or Firebase Auth)
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as UserProfile;
        if (parsed && parsed.uid && !LEGACY_DEMO_USER_IDS.includes(parsed.uid)) {
          return ensureValidUserProfile(parsed);
        }
      }
    } catch {
      // ignore invalid storage
    }
    return null;
  });

  // Navigation & Role State
  const [activeTab, setActiveTab] = useState<NavTab>(() =>
    currentUser?.role === 'student' ? 'recommendations' : 'home'
  );
  const [activeRole, setActiveRole] = useState<UserRole>(currentUser?.role || 'student');
  const [eventsDisplayMode, setEventsDisplayMode] = useState<CalendarDisplayMode>('grid');

  // Auth Modal State (Login & Sign Up)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');
  const [authModalPreferRole, setAuthModalPreferRole] = useState<'student' | 'organizer' | 'admin'>('student');
  const [linkedinPrefill, setLinkedinPrefill] = useState<LinkedInPrefill | null>(null);
  const [linkedinError, setLinkedinError] = useState<string | null>(null);

  const [isAuthReady, setIsAuthReady] = useState(false);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [authErrorBanner, setAuthErrorBanner] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Live Platform State (Zero Demo Data)
  const [events, setEvents] = useState<CollegeEvent[]>([]);
  const [registrations, setRegistrations] = useState<EventRegistration[]>([]);
  const [interactions, setInteractions] = useState<UserInteraction[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<UserProfile[]>([]);

  // Event Detail & Registration Modal State
  const [selectedEvent, setSelectedEvent] = useState<CollegeEvent | null>(null);
  const [registrationModalEvent, setRegistrationModalEvent] =
    useState<CollegeEvent | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);

  // Event Discovery Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | EventCategory>('All');
  const [collegeFilter, setCollegeFilter] = useState<string>('All');
  const [onlyEligibleFilter, setOnlyEligibleFilter] = useState<boolean>(false);
  const [topNLimit, setTopNLimit] = useState<number>(10);

  // Festival Homepage Interactive State
  const [festCategoryFilter, setFestCategoryFilter] = useState<
    'All' | 'Cultural' | 'Technical' | 'Workshops' | 'Guest Performances'
  >('All');
  const [festScheduleDay, setFestScheduleDay] = useState<1 | 2 | 3>(1);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  // Festival Homepage Section Visibility (Access via Admin Panel, Default: Disabled)
  const [sectionVisibility, setSectionVisibility] = useState<HomepageSectionVisibility>(() => {
    try {
      const saved = localStorage.getItem('careerra_section_visibility_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          starlitArena: Boolean(parsed.starlitArena),
          innovationEcosystem: Boolean(parsed.innovationEcosystem),
          entryPasses: Boolean(parsed.entryPasses),
        };
      }
    } catch {
      // ignore
    }
    return DEFAULT_SECTION_VISIBILITY;
  });

  const handleUpdateSectionVisibility = (newVisibility: HomepageSectionVisibility) => {
    setSectionVisibility(newVisibility);
    try {
      localStorage.setItem('careerra_section_visibility_v1', JSON.stringify(newVisibility));
    } catch {
      // ignore
    }
    showToast('Updated homepage section visibility settings');
  };

  // Profile Editor Local Inputs & Validation State
  const [newSkillInput, setNewSkillInput] = useState('');
  const [skillError, setSkillError] = useState<string | null>(null);
  const [interestError, setInterestError] = useState<string | null>(null);

  const [profileDraftName, setProfileDraftName] = useState('');
  const [profileDraftCollege, setProfileDraftCollege] = useState('');
  const [profileDraftBranch, setProfileDraftBranch] = useState('Computer Science (CSE)');
  const [profileDraftYear, setProfileDraftYear] = useState<number>(3);
  const [profileDraftCgpa, setProfileDraftCgpa] = useState<string>('8.0');
  const [profileDraftPhotoUrl, setProfileDraftPhotoUrl] = useState<string>('');
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // Persist currentUser to localStorage, sync role & populate profile draft fields
  useEffect(() => {
    try {
      if (currentUser) {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(currentUser));
        setActiveRole(currentUser.role);
        setProfileDraftName(currentUser.displayName || '');
        setProfileDraftCollege(currentUser.college || '');
        setProfileDraftBranch(currentUser.branch || 'Computer Science (CSE)');
        setProfileDraftYear(currentUser.year || 3);
        setProfileDraftCgpa(String(currentUser.cgpa ?? 8.0));
        setProfileDraftPhotoUrl(currentUser.photoUrl || '');
      } else {
        localStorage.removeItem(SESSION_STORAGE_KEY);
        setActiveRole('student');
      }
    } catch {
      // ignore storage errors
    }
  }, [currentUser]);

  // Active Student Profile for Recommendations & Eligibility
  const activeStudent: UserProfile = currentUser || DEFAULT_GUEST_PROFILE;

  // Load Initial Real State from Backend Store (/api/state)
  const fetchBackendState = async () => {
    try {
      const res = await fetch('/api/state');
      if (res.ok) {
        const data = (await res.json()) as {
          users: UserProfile[];
          events: CollegeEvent[];
          registrations: EventRegistration[];
          interactions: UserInteraction[];
        };
        const cleanEvents = (data.events || []).filter(
          (e) => !LEGACY_DEMO_EVENT_IDS.includes(e.eventId) && !e.eventId.startsWith('evt_intercollege_')
        );
        const cleanUsers = (data.users || []).filter(
          (u) =>
            !LEGACY_DEMO_USER_IDS.includes(u.uid) &&
            !u.uid.startsWith('usr_student_') &&
            !u.uid.startsWith('usr_organizer_') &&
            !['organizer@iitb.ac.in', 'arjun.mehta@iitb.ac.in', 'sanket.ghrc@gmail.com', 'priya.ghrc@gmail.com', 'ananya.pce@gmail.com', 'vijay@gmail.com', 'tushar@gmail.com', 'raju@gmail.com'].includes((u.email || '').toLowerCase())
        );
        const cleanRegistrations = (data.registrations || []).filter(
          (r) =>
            !LEGACY_DEMO_EVENT_IDS.includes(r.eventId) &&
            !r.eventId.startsWith('evt_intercollege_') &&
            !LEGACY_DEMO_USER_IDS.includes(r.userId)
        );
        const cleanInteractions = (data.interactions || []).filter(
          (i) =>
            !LEGACY_DEMO_EVENT_IDS.includes(i.eventId) &&
            !i.eventId.startsWith('evt_intercollege_')
        );
        setEvents(cleanEvents);
        setRegistrations(cleanRegistrations);
        setInteractions(cleanInteractions);
        setDirectoryUsers(cleanUsers);

        setCurrentUser((prev) => {
          if (!prev) return prev;
          const fresh = cleanUsers.find(
            (u) =>
              (prev.uid && u.uid === prev.uid) ||
              (prev.email && u.email?.toLowerCase() === prev.email?.toLowerCase())
          );
          if (fresh) {
            const updated = {
              ...prev,
              ...fresh,
              role: prev.role === 'admin' ? 'admin' : fresh.role,
              organizerVerified:
                prev.role === 'admin' || fresh.role === 'admin'
                  ? true
                  : Boolean(prev.organizerVerified || fresh.organizerVerified),
            };
            try {
              localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updated));
            } catch {}
            return updated;
          }
          return prev;
        });
      }
    } catch (err) {
      console.error('Failed to load backend state:', err);
    }
  };

  useEffect(() => {
    fetchBackendState();
  }, []);

  const handleScrapeEvents = async () => {
    const res = await fetch('/api/scraper/run', { method: 'POST' });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || 'Failed to scrape college websites.');
    }
    const summary = (await res.json()) as {
      totalFetched: number;
      addedCount: number;
      updatedCount: number;
      sources?: Array<{ name: string; status: string; fetchedCount: number }>;
    };
    await fetchBackendState();
    showToast(
      `Fetched ${summary.totalFetched} events from websites (${summary.addedCount} new, ${summary.updatedCount} updated)`
    );
    return summary;
  };

  // Listen to Firebase Auth State & sync UID
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (usr) => {
      setFirebaseUid(usr ? usr.uid : null);
      if (usr) {
        setCurrentUser((prev) => {
          if (!prev) return prev;
          if (prev.email?.toLowerCase() === usr.email?.toLowerCase()) {
            return { ...prev, uid: usr.uid };
          }
          return prev;
        });
        await purgeLegacyDemoDataFromFirestore().catch(() => {});
      }
      setIsAuthReady(true);
    });
    return () => unsub();
  }, []);

  // 1. Live Public Events from Firestore (Always active for all visitors)
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'events'),
      (snap) => {
        const loaded: CollegeEvent[] = [];
        snap.forEach((d) => {
          const evt = d.data() as CollegeEvent;
          if (
            !LEGACY_DEMO_EVENT_IDS.includes(evt.eventId) &&
            !evt.eventId.startsWith('evt_intercollege_')
          ) {
            loaded.push(evt);
          }
        });
        setEvents((prev) => {
          const map = new Map<string, CollegeEvent>();
          prev.forEach((e) => map.set(e.eventId, e));
          loaded.forEach((e) => map.set(e.eventId, e));
          return Array.from(map.values());
        });
      },
      (err) => {
        console.warn('Events Firestore live sync notice:', err);
      }
    );
    return () => unsub();
  }, []);

  // 2. Real-time Firestore Listeners when authenticated via Firebase
  useEffect(() => {
    if (!isAuthReady || !firebaseUid || !auth.currentUser) return;

    let isSubscribed = true;
    const uid = firebaseUid;
    const isBootstrapAdmin =
      isPlatformAdminEmail(auth.currentUser.email) || currentUser?.role === 'admin';

    // Listen to User's own profile document
    const userDocRef = doc(db, 'users', uid);
    const unsubUser = onSnapshot(
      userDocRef,
      (snap) => {
        if (!isSubscribed || !auth.currentUser || auth.currentUser.uid !== uid) {
          return;
        }
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setCurrentUser((prev) => {
            const preservedRole =
              prev && prev.uid === data.uid && prev.role === 'admin'
                ? 'admin'
                : data.role;
            return { ...data, role: preservedRole };
          });
          setActiveRole((prevRole) =>
            prevRole === 'admin' ? 'admin' : data.role
          );
          setDirectoryUsers((prev) => {
            const exists = prev.some((p) => p.uid === data.uid);
            return exists
              ? prev.map((p) => (p.uid === data.uid ? { ...data, role: p.role === 'admin' ? 'admin' : data.role } : p))
              : [data, ...prev];
          });
          fetch('/api/auth/sync-profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
          }).catch(() => {});
        }
      },
      (err) => {
        if (!isSubscribed || !auth.currentUser || auth.currentUser.uid !== uid) {
          return;
        }
        // Suppress quota/resource errors — these are Firebase free-tier limits,
        // not security issues. The app continues working via local store.
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.toLowerCase().includes('quota') ||
          msg.toLowerCase().includes('resource-exhausted') ||
          msg.toLowerCase().includes('resource_exhausted')
        ) {
          console.warn('[Firestore] Quota exceeded — using local store fallback.');
          return;
        }
        try {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        } catch (structuredErr) {
          setAuthErrorBanner(
            structuredErr instanceof Error ? structuredErr.message : String(structuredErr)
          );
        }
      }
    );

    // Listen to Registrations (all registrations if admin, or user's own)
    const regQuery = isBootstrapAdmin
      ? collection(db, 'registrations')
      : query(collection(db, 'registrations'), where('userId', '==', uid));
    const unsubRegs = onSnapshot(
      regQuery,
      (snap) => {
        if (!isSubscribed || !auth.currentUser || auth.currentUser.uid !== uid) {
          return;
        }
        const loaded: EventRegistration[] = [];
        snap.forEach((d) => {
          const r = d.data() as EventRegistration;
          if (
            !LEGACY_DEMO_EVENT_IDS.includes(r.eventId) &&
            !r.eventId.startsWith('evt_intercollege_') &&
            !LEGACY_DEMO_USER_IDS.includes(r.userId)
          ) {
            loaded.push(r);
          }
        });
        setRegistrations(loaded);
      },
      (err) => {
        if (!isSubscribed || !auth.currentUser || auth.currentUser.uid !== uid) {
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, 'registrations');
        } catch (structuredErr) {
          console.error(structuredErr);
        }
      }
    );

    // 4. Listen to User's Interactions
    const intQuery = query(collection(db, 'interactions'), where('userId', '==', uid));
    const unsubInts = onSnapshot(
      intQuery,
      (snap) => {
        if (!isSubscribed || !auth.currentUser || auth.currentUser.uid !== uid) {
          return;
        }
        const loaded: UserInteraction[] = [];
        snap.forEach((d) => {
          const item = d.data() as UserInteraction;
          if (
            !LEGACY_DEMO_EVENT_IDS.includes(item.eventId) &&
            !item.eventId.startsWith('evt_intercollege_')
          ) {
            loaded.push(item);
          }
        });
        setInteractions(loaded);
      },
      (err) => {
        if (!isSubscribed || !auth.currentUser || auth.currentUser.uid !== uid) {
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, 'interactions');
        } catch (structuredErr) {
          console.error(structuredErr);
        }
      }
    );

    // 5. If Platform Admin, also listen to all users in Firestore
    let unsubUsers = () => {};
    if (isBootstrapAdmin) {
      unsubUsers = onSnapshot(
        collection(db, 'users'),
        (snap) => {
          if (!isSubscribed || !auth.currentUser || auth.currentUser.uid !== uid) return;
          const loadedUsers: UserProfile[] = [];
          snap.forEach((d) => {
            const u = d.data() as UserProfile;
            if (
              !LEGACY_DEMO_USER_IDS.includes(u.uid) &&
              !u.uid.startsWith('usr_student_') &&
              !u.uid.startsWith('usr_organizer_') &&
              !['organizer@iitb.ac.in', 'arjun.mehta@iitb.ac.in', 'sanket.ghrc@gmail.com', 'priya.ghrc@gmail.com', 'ananya.pce@gmail.com', 'vijay@gmail.com', 'tushar@gmail.com', 'raju@gmail.com'].includes((u.email || '').toLowerCase())
            ) {
              loadedUsers.push(u);
            }
          });
          setDirectoryUsers(loadedUsers);
        },
        (err) => {
          console.warn('Directory users Firestore listener notice:', err);
        }
      );
    }

    return () => {
      isSubscribed = false;
      unsubUser();
      unsubRegs();
      unsubInts();
      unsubUsers();
    };
  }, [isAuthReady, firebaseUid]);

  // Event ids this student registered for (the "Attended" part of the RankBERT query)
  const myRegisteredEventIds = useMemo(
    () =>
      registrations
        .filter((r) => r.userId === activeStudent.uid && r.status !== 'cancelled')
        .map((r) => r.eventId),
    [registrations, activeStudent.uid]
  );

  // Fetch RankBERT recommendations via React Query from the Express backend (/api/recommendations).
  // RankBERT is the only ranking algorithm: if its Python service is offline we show an error,
  // never results from another algorithm.
  const {
    data: recommendationsData,
    isFetching: isComputingRecs,
    isLoading: isLoadingRecs,
    error: recommendationsError,
  } = useQuery({
    queryKey: [
      'recommendations',
      activeStudent.uid,
      activeStudent.branch,
      activeStudent.year,
      activeStudent.cgpa,
      activeStudent.interests.join(','),
      activeStudent.skills.join(','),
      activeStudent.pastEvents.join(','),
      myRegisteredEventIds.join(','),
      events.map((e) => `${e.eventId}:${e.moderationStatus}:${e.title}:${e.tags.join(',')}`).join('|'),
      topNLimit,
    ],
    queryFn: async (): Promise<RankBertRecommendationResponse | null> => {
      if (events.length === 0) return null;
      const res = await fetch('/api/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student: activeStudent,
          events,
          topN: topNLimit,
          registeredEventIds: myRegisteredEventIds,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(body.message || `Recommendation request failed (${res.status})`);
      }
      return (await res.json()) as RankBertRecommendationResponse;
    },
    retry: false,
    staleTime: 60_000,
  });

  const recommendations: RecommendationItem[] = recommendationsData?.recommendations ?? [];

  // Map eventId -> RecommendationItem for fast lookup
  const recommendationByEventId = useMemo(() => {
    const map = new Map<string, RecommendationItem>();
    for (const item of recommendations) {
      map.set(item.event.eventId, item);
    }
    return map;
  }, [recommendations]);

  // All published (approved) events for the "All Events" catalog
  const publishedEvents = useMemo(() => {
    return events.filter((e) => e.moderationStatus === 'approved');
  }, [events]);

  // Unique host colleges within all published events
  const uniqueColleges = useMemo(() => {
    const set = new Set<string>(publishedEvents.map((e) => e.college));
    return ['All', ...Array.from(set)];
  }, [publishedEvents]);

  // Unique categories within all published events
  const publishedCategories = useMemo(() => {
    const set = new Set<EventCategory>(publishedEvents.map((e) => e.category));
    return EVENT_CATEGORIES.filter((cat) => set.has(cat));
  }, [publishedEvents]);

  // Filtered Published Events for "All Events" Page
  const filteredEvents = useMemo(() => {
    return publishedEvents.filter((e) => {
      if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
      if (collegeFilter !== 'All' && e.college !== collegeFilter) return false;
      if (onlyEligibleFilter) {
        const rec = recommendationByEventId.get(e.eventId);
        if (rec && !rec.isEligible) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hay = `${e.title} ${e.description} ${e.college} ${e.category} ${e.tags.join(' ')}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [
    publishedEvents,
    categoryFilter,
    collegeFilter,
    onlyEligibleFilter,
    searchQuery,
    recommendationByEventId,
  ]);

  // Interaction Logger (Logs to backend store + Firestore when authenticated)
  const recordInteraction = async (eventId: string, type: InteractionType) => {
    const newInt: UserInteraction = {
      interactionId: `int_${activeStudent.uid}_${eventId}_${Date.now()}`,
      userId: activeStudent.uid,
      eventId,
      type,
      timestamp: new Date().toISOString(),
    };
    setInteractions((prev) => [newInt, ...prev.slice(0, 99)]);

    fetch('/api/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: activeStudent.uid,
        eventId,
        type,
      }),
    }).catch(() => {});

    if (auth.currentUser && activeStudent.uid === auth.currentUser.uid) {
      try {
        await logInteractionInFirestore(auth.currentUser.uid, eventId, type);
      } catch (err) {
        console.warn('Interaction log skipped:', err);
      }
    }
  };

  // Open Event Detail & Log View Interaction
  const handleInspectEvent = (event: CollegeEvent) => {
    setSelectedEvent(event);
    recordInteraction(event.eventId, 'view');
  };

  // Open Student Registration & QR Payment Modal when clicking Register
  const handleRegisterForEvent = (event: CollegeEvent) => {
    if (!currentUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast('Please log in or create an account to register for events');
      return;
    }

    setSelectedEvent(null);
    setRegistrationModalEvent(event);
  };

  // Complete Registration after Student Details Verification & QR Code Payment
  const handleConfirmRegistrationWithPayment = async (
    event: CollegeEvent,
    details: ConfirmedRegistrationInput
  ) => {
    if (!currentUser) return;

    setIsRegistering(true);
    try {
      const regId = `${currentUser.uid}_${event.eventId}`;
      const localReg: EventRegistration = {
        registrationId: regId,
        userId: currentUser.uid,
        userEmail: details.userEmail,
        userName: details.userName,
        userPhone: details.userPhone,
        userBranch: details.userBranch,
        userCollege: details.userCollege,
        userYear: details.userYear,
        userCgpa: details.userCgpa,
        eventId: event.eventId,
        eventTitle: event.title,
        eventCategory: event.category,
        organizerId: event.organizerId,
        status: 'registered',
        amountPaid: details.amountPaid,
        paymentStatus: details.paymentStatus,
        transactionId: details.transactionId,
        registeredAt: new Date().toISOString(),
      };

      // Save to backend persistent store
      await fetch('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(localReg),
      });

      // Also save to Firestore if authenticated with Firebase
      if (auth.currentUser && currentUser.uid === auth.currentUser.uid) {
        try {
          await registerStudentForEventInFirestore(currentUser, event, localReg);
        } catch (fsErr) {
          console.warn('Firestore registration sync notice:', fsErr);
        }
      }

      // Update local state immediately
      setRegistrations((prev) => [
        localReg,
        ...prev.filter((r) => r.registrationId !== regId),
      ]);
      setEvents((prev) =>
        prev.map((e) =>
          e.eventId === event.eventId
            ? { ...e, registeredCount: (e.registeredCount || 0) + 1 }
            : e
        )
      );

      // Sync updated student details & pastEvents history
      const nextPast = currentUser.pastEvents.includes(event.category)
        ? currentUser.pastEvents
        : [...currentUser.pastEvents, event.category];

      handleUpdateActiveStudentProfile({
        displayName: details.userName,
        college: details.userCollege,
        branch: details.userBranch,
        year: details.userYear,
        cgpa: details.userCgpa,
        pastEvents: nextPast,
      });

      await recordInteraction(event.eventId, 'register');
      setRegistrationModalEvent(null);
      showToast(
        details.amountPaid > 0
          ? `Payment ₹${details.amountPaid} verified (${details.transactionId}) — Marked as REGISTERED for "${event.title}"`
          : `Confirmed registration for "${event.title}"`
      );
    } catch (err) {
      setAuthErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRegistering(false);
    }
  };

  // Cancel Registration
  const handleCancelRegistration = async (
    registration: EventRegistration,
    event: CollegeEvent
  ) => {
    setIsRegistering(true);
    try {
      await fetch(`/api/registrations/${registration.registrationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled' }),
      });

      if (auth.currentUser && registration.userId === auth.currentUser.uid) {
        try {
          await updateRegistrationStatusInFirestore(registration, event, 'cancelled');
        } catch (fsErr) {
          console.warn('Firestore cancel sync notice:', fsErr);
        }
      }

      setRegistrations((prev) =>
        prev.map((r) =>
          r.registrationId === registration.registrationId
            ? { ...r, status: 'cancelled' }
            : r
        )
      );
      setEvents((prev) =>
        prev.map((e) =>
          e.eventId === event.eventId
            ? { ...e, registeredCount: Math.max(0, (e.registeredCount || 1) - 1) }
            : e
        )
      );
      if (selectedEvent?.eventId === event.eventId) {
        setSelectedEvent((prev) =>
          prev
            ? { ...prev, registeredCount: Math.max(0, (prev.registeredCount || 1) - 1) }
            : null
        );
      }
      showToast(`Cancelled registration for "${event.title}"`);
    } catch (err) {
      setAuthErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRegistering(false);
    }
  };

  // Update Active User Profile (Interests, Skills, Branch, Year, CGPA, Role)
  const handleUpdateActiveStudentProfile = async (
    updates: Partial<UserProfile>
  ) => {
    const updatedProfile: UserProfile = {
      ...activeStudent,
      ...updates,
    };

    if (currentUser) {
      setCurrentUser(updatedProfile);
      if (updates.role) {
        setActiveRole(updates.role);
      }
      setDirectoryUsers((prev) =>
        prev.map((p) => (p.uid === updatedProfile.uid ? updatedProfile : p))
      );

      fetch(`/api/users/${updatedProfile.uid}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      }).catch(() => {});

      if (auth.currentUser && updatedProfile.uid === auth.currentUser.uid) {
        try {
          await updateStudentProfileInFirestore(auth.currentUser.uid, updates);
        } catch (err) {
          console.warn('Profile Firestore update notice:', err);
        }
      }
    }
  };

  // Validated Save for Profile Form (All Account Types: Student, Organizer, Admin)
  const handleSaveValidatedProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      return;
    }

    const errs: Record<string, string> = {};
    const photoErr = validatePhotoUrl(profileDraftPhotoUrl);
    if (photoErr) errs.photoUrl = photoErr;

    const nameErr = validateDisplayName(profileDraftName);
    if (nameErr) errs.displayName = nameErr;

    const collegeErr = validateCollegeName(profileDraftCollege);
    if (collegeErr) errs.college = collegeErr;

    const branchErr = validateBranch(profileDraftBranch);
    if (branchErr) errs.branch = branchErr;

    const yearErr = validateStudyYear(profileDraftYear);
    if (yearErr) errs.year = yearErr;

    const cgpaErr = validateCgpa(profileDraftCgpa);
    if (cgpaErr) errs.cgpa = cgpaErr;

    setProfileErrors(errs);
    if (Object.keys(errs).length > 0) {
      return;
    }

    await handleUpdateActiveStudentProfile({
      displayName: profileDraftName.trim(),
      photoUrl: profileDraftPhotoUrl.trim(),
      college: profileDraftCollege.trim(),
      branch: profileDraftBranch,
      year: Number(profileDraftYear),
      cgpa: Number(parseFloat(profileDraftCgpa).toFixed(2)),
    });
    showToast(`Saved profile changes for ${profileDraftName.trim()}`);
  };

  // Toggle Interest Category on Active Student
  const handleToggleInterest = (cat: EventCategory) => {
    if (!currentUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      return;
    }
    setInterestError(null);
    const exists = activeStudent.interests.includes(cat);
    const nextInterests = exists
      ? activeStudent.interests.filter((i) => i !== cat)
      : [...activeStudent.interests, cat];

    const validationErr = validateInterests(nextInterests);
    if (validationErr) {
      setInterestError(validationErr);
      return;
    }

    handleUpdateActiveStudentProfile({ interests: nextInterests });
    showToast(`Updated preferred categories for ${activeStudent.displayName}`);
  };

  // Add/Remove Skill on Active Student
  const handleAddSkill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      return;
    }
    const validationErr = validateSingleSkill(newSkillInput, activeStudent.skills);
    if (validationErr) {
      setSkillError(validationErr);
      return;
    }

    setSkillError(null);
    const clean = newSkillInput.trim();
    handleUpdateActiveStudentProfile({
      skills: [...activeStudent.skills, clean],
    });
    showToast(`Added skill "${clean}"`);
    setNewSkillInput('');
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    if (!currentUser) return;
    if (activeStudent.skills.length <= 1) {
      setSkillError('At least one skill must remain on your profile.');
      return;
    }
    setSkillError(null);
    handleUpdateActiveStudentProfile({
      skills: activeStudent.skills.filter((s) => s !== skillToRemove),
    });
  };

  // Organizer Create / Update Event
  const handleSaveOrganizerEvent = async (
    eventInput: Omit<CollegeEvent, 'createdAt' | 'updatedAt'>,
    isEdit: boolean
  ) => {
    const finalOrganizerId = isEdit
      ? eventInput.organizerId
      : auth.currentUser?.uid || currentUser?.uid || eventInput.organizerId;

    const payload: CollegeEvent = {
      ...eventInput,
      organizerId: finalOrganizerId,
    };

    let savedPayload: CollegeEvent = payload;

    try {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = (await res.json()) as { event: CollegeEvent };
        if (data.event) {
          savedPayload = data.event;
        }
      }
    } catch (err) {
      console.warn('Backend save notice:', err);
    }

    setEvents((prev) => {
      const exists = prev.some((e) => e.eventId === savedPayload.eventId);
      return exists
        ? prev.map((e) => (e.eventId === savedPayload.eventId ? savedPayload : e))
        : [savedPayload, ...prev];
    });

    if (auth.currentUser) {
      try {
        await createOrUpdateEventInFirestore(
          {
            ...savedPayload,
            organizerId: isEdit ? savedPayload.organizerId : auth.currentUser.uid,
          },
          isEdit,
          currentUser
        );
      } catch (err) {
        console.warn('Firestore event save notice:', err);
      }
    }

    // Safely ensure the creator's interests include the newly created event category so they also see it in student view
    try {
      const currentInterests = Array.isArray(currentUser?.interests) ? currentUser.interests : [];
      if (currentUser && !currentInterests.includes(savedPayload.category)) {
        handleUpdateActiveStudentProfile({
          interests: [...currentInterests, savedPayload.category],
        });
      }
    } catch (catErr) {
      console.warn('Profile category sync notice:', catErr);
    }

    showToast(
      isEdit
        ? `Updated event "${savedPayload.title}"`
        : `Published "${savedPayload.title}" — now live in discovery & recommendations`
    );
  };

  // Organizer / Admin Delete Event
  const handleDeleteEvent = async (eventId: string) => {
    await fetch(`/api/events/${eventId}`, {
      method: 'DELETE',
    }).catch(() => {});

    if (auth.currentUser) {
      try {
        await deleteEventInFirestore(eventId);
      } catch (err) {
        console.warn('Firestore event delete notice:', err);
      }
    }

    setEvents((prev) => prev.filter((e) => e.eventId !== eventId));
    setRegistrations((prev) => prev.filter((r) => r.eventId !== eventId));
    if (selectedEvent?.eventId === eventId) {
      setSelectedEvent(null);
    }
    showToast('Deleted event from catalog');
  };

  // Update Registration Status (Attended, Cancelled, Registered, or Payment Verified)
  const handleUpdateRegistrationStatus = async (
    reg: EventRegistration,
    newStatus: RegistrationStatus,
    newPaymentStatus?: 'paid' | 'free'
  ) => {
    const evt = events.find((e) => e.eventId === reg.eventId);
    await fetch(`/api/registrations/${reg.registrationId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: newStatus,
        ...(newPaymentStatus ? { paymentStatus: newPaymentStatus } : {}),
      }),
    }).catch(() => {});

    if (auth.currentUser) {
      try {
        await updateRegistrationStatusInFirestore(reg, evt, newStatus);
      } catch (err) {
        console.warn('Firestore registration update notice:', err);
      }
    }

    setRegistrations((prev) =>
      prev.map((r) =>
        r.registrationId === reg.registrationId
          ? {
              ...r,
              status: newStatus,
              ...(newPaymentStatus ? { paymentStatus: newPaymentStatus } : {}),
            }
          : r
      )
    );

    if (newStatus === 'cancelled' && evt) {
      setEvents((prev) =>
        prev.map((e) =>
          e.eventId === evt.eventId
            ? { ...e, registeredCount: Math.max(0, (e.registeredCount || 1) - 1) }
            : e
        )
      );
    } else if (reg.status === 'cancelled' && newStatus === 'registered' && evt) {
      setEvents((prev) =>
        prev.map((e) =>
          e.eventId === evt.eventId
            ? { ...e, registeredCount: (e.registeredCount || 0) + 1 }
            : e
        )
      );
    }

    showToast(`Updated registration for ${reg.userName} (${newStatus.toUpperCase()})`);
  };

  // Organizer Mark Attendance
  const handleMarkAttendance = async (reg: EventRegistration) => {
    await handleUpdateRegistrationStatus(reg, 'attended');
  };

  // Admin Moderate Event
  const handleModerateEvent = async (
    eventId: string,
    status: ModerationStatus
  ) => {
    await fetch(`/api/events/${eventId}/moderation`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ moderationStatus: status }),
    }).catch(() => {});

    if (auth.currentUser) {
      try {
        await moderateEventInFirestore(eventId, status);
      } catch (err) {
        console.warn('Firestore moderation sync notice:', err);
      }
    }
    setEvents((prev) =>
      prev.map((e) =>
        e.eventId === eventId ? { ...e, moderationStatus: status } : e
      )
    );
    showToast(`Event marked as ${status.toUpperCase()}`);
  };

  // Admin Change User Role
  const handleChangeUserRole = async (uid: string, role: UserRole) => {
    const organizerVerified = role === 'admin' ? true : undefined;
    await fetch(`/api/users/${uid}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        organizerVerified !== undefined ? { role, organizerVerified } : { role }
      ),
    }).catch(() => {});

    if (auth.currentUser) {
      try {
        await updateUserRoleInFirestore(uid, role);
      } catch (err) {
        console.warn('Firestore role update notice:', err);
      }
    }
    setDirectoryUsers((prev) =>
      prev.map((u) => (u.uid === uid ? { ...u, role } : u))
    );
    if (currentUser?.uid === uid) {
      setCurrentUser((prev) => (prev ? { ...prev, role } : null));
      setActiveRole(role);
    }
    showToast(`Updated user role to ${role.toUpperCase()}`);
  };

  // Admin Verify or Revoke College Organizer
  const handleVerifyOrganizer = async (uid: string, organizerVerified: boolean) => {
    await fetch(`/api/users/${uid}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organizerVerified }),
    }).catch(() => {});

    if (auth.currentUser) {
      try {
        await verifyOrganizerInFirestore(uid, organizerVerified);
      } catch (err) {
        console.warn('Firestore organizer verification sync notice:', err);
      }
    }
    setDirectoryUsers((prev) =>
      prev.map((u) => (u.uid === uid ? { ...u, organizerVerified } : u))
    );
    if (currentUser?.uid === uid) {
      setCurrentUser((prev) => {
        if (!prev) return null;
        const updated = { ...prev, organizerVerified };
        try {
          localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updated));
        } catch {}
        return updated;
      });
    }
    showToast(
      organizerVerified
        ? 'College Organizer verified — account can now publish events'
        : 'Revoked College Organizer verification'
    );
  };

  // Admin Update Student / User Profile (matches college name)
  const handleAdminUpdateUserProfile = async (uid: string, updates: Partial<UserProfile>) => {
    try {
      await fetch(`/api/users/${uid}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });

      if (auth.currentUser) {
        await updateUserProfileInFirestore(uid, updates).catch(() => {});
      }

      setDirectoryUsers((prev) =>
        prev.map((u) => (u.uid === uid ? { ...u, ...updates } : u))
      );

      if (currentUser?.uid === uid) {
        setCurrentUser((prev) => (prev ? { ...prev, ...updates } : null));
      }

      showToast('Student academic profile updated successfully');
    } catch (err) {
      console.error('Failed to update student profile:', err);
      showToast('Failed to update student profile');
    }
  };

  // Admin Delete Student Account
  const handleAdminDeleteUser = async (uid: string) => {
    try {
      await fetch(`/api/users/${uid}`, {
        method: 'DELETE',
      });

      if (auth.currentUser) {
        await deleteUserInFirestore(uid).catch(() => {});
      }

      setDirectoryUsers((prev) => prev.filter((u) => u.uid !== uid));
      setRegistrations((prev) => prev.filter((r) => r.userId !== uid));

      showToast('Student account removed successfully');
    } catch (err) {
      console.error('Failed to remove student account:', err);
      showToast('Failed to remove student account');
    }
  };

  // Admin Create Student for College
  const handleAdminCreateStudent = async (studentData: Partial<UserProfile> & { password?: string }) => {
    try {
      const res = await fetch('/api/admin/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(studentData),
      });
      const data = await res.json();
      if (!res.ok || !data.user) {
        throw new Error(data.error || 'Failed to create student account');
      }

      const createdUser: UserProfile = data.user;
      setDirectoryUsers((prev) => [createdUser, ...prev.filter((u) => u.uid !== createdUser.uid)]);

      if (auth.currentUser) {
        await syncUserProfileToFirestore(createdUser).catch(() => {});
      }

      showToast(`Student account created for ${createdUser.displayName} (${createdUser.college})`);
    } catch (err) {
      console.error('Failed to create student account:', err);
      throw err;
    }
  };

  // Email/Password Auth Success Handler
  const handleAuthSuccess = (profile: UserProfile, isNewSignup: boolean) => {
    setAuthErrorBanner(null);
    setCurrentUser(profile);
    setDirectoryUsers((prev) => {
      const exists = prev.some((p) => p.uid === profile.uid);
      return exists
        ? prev.map((p) => (p.uid === profile.uid ? profile : p))
        : [profile, ...prev];
    });
    setActiveRole(profile.role);
    setCategoryFilter('All');
    setCollegeFilter('All');

    if (profile.role === 'organizer' || profile.role === 'admin') {
      setActiveTab('dashboard');
    } else {
      setActiveTab('recommendations');
    }

    showToast(
      isNewSignup
        ? `Account created for ${profile.displayName}`
        : `Logged in as ${profile.displayName} (${profile.role.toUpperCase()})`
    );
  };

  // Back from LinkedIn (?li_ticket=... / ?li_error=...): log the user in, or open the pre-filled sign-up form.
  const linkedinHandled = useRef(false);
  useEffect(() => {
    if (linkedinHandled.current) return;
    linkedinHandled.current = true;
    consumeLinkedInRedirect().then((result) => {
      if (!result) return;
      if (result.type === 'login') {
        handleAuthSuccess(result.user, false);
      } else if (result.type === 'signup') {
        setLinkedinError(null);
        setLinkedinPrefill(result.prefill);
        setAuthModalMode('signup');
        setIsAuthModalOpen(true);
      } else {
        setLinkedinPrefill(null);
        setLinkedinError(result.message);
        setAuthModalMode('login');
        setIsAuthModalOpen(true);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Google Sign-In Handler
  const handleGoogleSignIn = async (customSignupProfile?: Partial<UserProfile>) => {
    setAuthErrorBanner(null);
    try {
      const profile = await signInWithGoogle(customSignupProfile);
      if (profile) {
        setCurrentUser(profile);
        setDirectoryUsers((prev) => {
          const exists = prev.some((p) => p.uid === profile.uid);
          return exists
            ? prev.map((p) => (p.uid === profile.uid ? profile : p))
            : [profile, ...prev];
        });
        setActiveRole(profile.role);
        setCategoryFilter('All');
        setCollegeFilter('All');

        await fetch('/api/auth/sync-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(profile),
        }).catch(() => {});

        if (profile.role === 'organizer' || profile.role === 'admin') {
          setActiveTab('dashboard');
        } else {
          setActiveTab('recommendations');
        }
        showToast(`Signed in as ${profile.displayName} (${profile.role.toUpperCase()})`);
      }
    } catch (err) {
      setAuthErrorBanner(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSignOut = async () => {
    setAuthErrorBanner(null);
    await logOutUser();
    setCurrentUser(null);
    setActiveRole('student');
    setActiveTab('home');
    showToast('Signed out of Careerra');
  };

  const handleNavigateToPublishEvent = () => {
    if (currentUser?.role === 'organizer' || currentUser?.role === 'admin') {
      setActiveTab('dashboard');
    } else if (!currentUser) {
      setAuthModalMode('login');
      setAuthModalPreferRole('organizer');
      setIsAuthModalOpen(true);
    } else {
      showToast('A College Organizer account is required to publish inter-college events.');
    }
  };

  // Active Student Registrations
  const activeStudentRegistrations = useMemo(
    () =>
      currentUser
        ? registrations.filter((r) => r.userId === currentUser.uid)
        : [],
    [registrations, currentUser]
  );

  // Upcoming Deadlines sorted chronologically (from all published events)
  const upcomingDeadlines = useMemo(() => {
    return [...publishedEvents]
      .sort((a, b) => a.deadline.localeCompare(b.deadline))
      .slice(0, 5);
  }, [publishedEvents]);

  // Keep Student navigation simple: only Recommended Events, All Events, and Profile.
  // Organizers and Admins keep their full tabs (including Dashboard).
  const navItems: { id: NavTab; label: string }[] = useMemo(() => {
    if (currentUser?.role === 'student') {
      return [
        { id: 'recommendations', label: 'Recommended Events' },
        { id: 'events', label: 'All Events' },
        { id: 'profile', label: 'Profile' },
      ];
    }
    if (currentUser?.role === 'organizer' || currentUser?.role === 'admin') {
      return [
        { id: 'home', label: 'Home' },
        { id: 'events', label: 'All Events' },
        { id: 'dashboard', label: 'Dashboard' },
        { id: 'profile', label: 'Profile' },
      ];
    }
    return [
      { id: 'home', label: 'Home' },
      { id: 'events', label: 'All Events' },
      { id: 'recommendations', label: 'Recommended Events' },
      { id: 'profile', label: 'Profile' },
    ];
  }, [currentUser?.role]);

  useEffect(() => {
    if (currentUser?.role === 'student' && (activeTab === 'home' || activeTab === 'dashboard')) {
      setActiveTab('recommendations');
    } else if (
      (currentUser?.role === 'organizer' || currentUser?.role === 'admin') &&
      activeTab === 'recommendations'
    ) {
      setActiveTab('dashboard');
    }
  }, [currentUser?.role, activeTab]);

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col">
      {/* =====================================================================
           STRICT 3-ZONE TOP BAR CONTRACT
           Zone 1: Single text element wordmark
           Zone 2: Clean text navigation links
           Zone 3: 1-2 primary actions
         ===================================================================== */}
      {/* =====================================================================
           FESTIVAL NAVIGATION BAR (Clean, Responsive & Elegant)
         ===================================================================== */}
      <header className="sticky top-0 z-30 flex items-center justify-between px-6 py-4 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
        {/* Zone 1: Festival Wordmark & Official Logo */}
        <a
          href={currentUser?.role === 'student' ? '#recommendations' : '#home'}
          onClick={(e) => {
            e.preventDefault();
            setActiveTab(currentUser?.role === 'student' ? 'recommendations' : 'home');
          }}
          className="text-2xl font-black tracking-tight text-slate-900 whitespace-nowrap font-['Outfit'] flex items-center gap-2.5 group"
        >
          <CareerraLogo size="md" />
          <span>Careerra</span>
        </a>

        {/* Zone 2: Clean Text Navigation Links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`py-1 transition-colors whitespace-nowrap border-b-2 font-['Outfit'] text-sm tracking-wide ${
                activeTab === item.id
                  ? 'border-amber-500 text-slate-950 font-bold'
                  : 'border-transparent text-slate-600 hover:text-slate-950 font-medium'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1-2 Primary Actions (Festival Pass / Account Controls / Admin Access) */}
        <div className="flex items-center gap-2.5">
          {/* Admin Console Shortcut for Admins */}
          {currentUser?.role === 'admin' && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('dashboard');
              }}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors font-['Outfit'] ${
                activeTab === 'dashboard'
                  ? 'bg-amber-500 text-slate-950 shadow-xs ring-2 ring-amber-300'
                  : 'bg-slate-900 hover:bg-slate-800 text-white shadow-xs'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
              <span>Admin Console</span>
            </button>
          )}

          {currentUser ? (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <UserAvatar
                  displayName={currentUser.displayName}
                  photoUrl={currentUser.photoUrl}
                  size="xs"
                />
                <span className="truncate max-w-[120px] font-semibold font-['Outfit']">
                  {currentUser.displayName.split(' ')[0]}
                </span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap font-['Outfit']"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Log Out</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('login');
                  setAuthModalPreferRole('student');
                  setIsAuthModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap font-['Outfit']"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Log In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('signup');
                  setAuthModalPreferRole('student');
                  setIsAuthModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 rounded-lg shadow-xs hover:shadow-md transition-all whitespace-nowrap font-['Outfit']"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Register Now</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Mobile Navigation Bar */}
      <div className="flex md:hidden items-center justify-around border-b border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-600">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`px-2.5 py-1.5 rounded-md whitespace-nowrap ${
              activeTab === item.id
                ? 'bg-slate-900 text-white font-semibold'
                : 'text-slate-600'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-40 flex items-center gap-2.5 rounded-lg bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg border border-slate-700">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Structured Firestore Error Banner — only shown for real security/permission errors, not quota */}
      {authErrorBanner &&
        !authErrorBanner.toLowerCase().includes('quota') &&
        !authErrorBanner.toLowerCase().includes('resource-exhausted') &&
        !authErrorBanner.toLowerCase().includes('resource_exhausted') && (
        <div className="mx-auto max-w-7xl w-full px-6 pt-4">
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800 flex items-start justify-between gap-4">
            <div className="space-y-1 break-all font-mono">
              <div className="font-sans font-semibold text-red-900">
                Database Security / Permission Diagnostic:
              </div>
              <div>{authErrorBanner}</div>
            </div>
            <button
              type="button"
              onClick={() => setAuthErrorBanner(null)}
              className="text-red-600 hover:text-red-900 shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
           MAIN WORKSPACE VIEWPORT (1440px Desktop Presence)
         ===================================================================== */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
        {/* ===================================================================
             TAB 1: HOME
           =================================================================== */}
        {activeTab === 'home' && (
          <div className="space-y-16">
            {/* =================================================================
                 SECTION 1: HERO SECTION
               ================================================================= */}
            <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#0a0f1d] text-white shadow-xl">
              {/* Festival Spotlight & Ambient Stage Glow */}
              <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-amber-500/15 blur-3xl pointer-events-none" />
              <div className="absolute top-1/2 -right-32 w-96 h-96 rounded-full bg-violet-600/15 blur-3xl pointer-events-none" />

              <img
                src={HERO_BANNER_SRC}
                alt="University students celebrating at Careerra festival"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-luminosity"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0a0f1d] via-[#0a0f1d]/90 to-[#0a0f1d]/50" />

              <div className="relative z-10 p-8 sm:p-12 lg:p-16 max-w-4xl space-y-6">
                {/* Festival Kicker Badge */}
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400/10 border border-amber-400/25 text-amber-300 text-xs font-semibold tracking-wide font-['Outfit']">
                  <Flame className="h-3.5 w-3.5 text-amber-400 animate-pulse" />
                  <span>Annual Inter-College Cultural &amp; Tech Festival · Careerra</span>
                </div>

                {/* Hero Headline */}
                <h1
                  className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-[1.08] font-['Outfit']"
                  style={{ textWrap: 'balance' }}
                >
                  Ignite the Stage, <br className="hidden sm:inline" />
                  <span className="bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 bg-clip-text text-transparent">
                    Unleash the Future.
                  </span>
                </h1>

                {/* Festival Short Description */}
                <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl font-light">
                  Join over 12,000 students and 45+ premier universities for India's most energetic 3-day inter-college festival. Experience high-octane AI hackathons, electric dance battles, robotics arenas, hands-on masterclasses, and unforgettable star night concerts.
                </p>

                {/* Date, Venue, College Info Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 pb-2 text-xs text-slate-300 border-y border-white/10">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Festival Dates</div>
                      <div className="font-semibold text-white font-mono tabular-nums">Nov 18–20, 2026</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Venue</div>
                      <div className="font-semibold text-white truncate max-w-[140px]">Amphitheater &amp; Arena</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Consortium</div>
                      <div className="font-semibold text-white">45+ Colleges</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Prize Pool</div>
                      <div className="font-semibold text-amber-300 font-mono tabular-nums">₹5,00,000+</div>
                    </div>
                  </div>
                </div>

                {/* CTA Action Buttons */}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('fest-competitions');
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                      else setActiveTab('events');
                    }}
                    className="px-6 py-3 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 rounded-xl shadow-md hover:shadow-lg transition-all whitespace-nowrap font-['Outfit'] flex items-center gap-2"
                  >
                    <Compass className="h-4 w-4" />
                    <span>Explore Events &amp; Schedule</span>
                  </button>

                  {!currentUser ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthModalMode('signup');
                        setAuthModalPreferRole('student');
                        setIsAuthModalOpen(true);
                      }}
                      className="px-6 py-3 text-xs font-bold text-white border border-white/25 bg-white/10 hover:bg-white/20 rounded-xl transition-all whitespace-nowrap font-['Outfit'] flex items-center gap-2"
                    >
                      <Ticket className="h-4 w-4 text-amber-300" />
                      <span>Register for Fest</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (events.length > 0) {
                          handleRegisterForEvent(events[0]);
                        } else {
                          setActiveTab('events');
                        }
                      }}
                      className="px-6 py-3 text-xs font-bold text-white border border-white/25 bg-white/10 hover:bg-white/20 rounded-xl transition-all whitespace-nowrap font-['Outfit'] flex items-center gap-2"
                    >
                      <Ticket className="h-4 w-4 text-amber-300" />
                      <span>Get Instant Fest Pass</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleNavigateToPublishEvent}
                    className="px-5 py-3 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap font-['Outfit'] flex items-center gap-1.5"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Publish Event (Organizers)</span>
                  </button>
                </div>

                {/* Fest Quick Ticker */}
                <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="font-mono tabular-nums text-amber-400 font-semibold">{events.length}</span> Active Competitions
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-amber-400 font-semibold">{directoryUsers.length}</span> Campus Members
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-amber-400 font-semibold">{registrations.length}</span> Pass Registrations
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-300 font-medium">Nov 18–20, 2026</span>
                </div>
              </div>
            </section>

            {/* =================================================================
                 SECTION 2: ABOUT THE FEST
               ================================================================= */}
            <section className="space-y-8">
              <div className="max-w-3xl space-y-2">
                <div className="text-xs font-bold tracking-widest text-amber-600 uppercase font-['Outfit']">
                  The Fest Experience
                </div>
                <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 font-['Outfit']">
                  Where Campus Culture Meets Engineering Excellence
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Careerra is the annual flagship celebration uniting student creators, competitive coders, roboticists, and performers from across India. Over three electric days and starlit nights, campus grounds transform into an arena of artistic expression, technical breakthroughs, and high-energy celebration.
                </p>
              </div>

              {/* Three Festival Pillars */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="p-6 rounded-2xl bg-white border border-slate-200/90 shadow-xs hover:border-amber-400 hover:shadow-md transition-all space-y-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <Music className="h-6 w-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-slate-900 font-['Outfit']">
                      Cultural &amp; Performing Arts
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Battle of the Bands, all-style street choreography, theatrical dramatics, classical solo vocals, and campus fashion runways judged by industry icons.
                    </p>
                  </div>
                  <div className="text-xs font-semibold text-amber-600 font-['Outfit']">
                    12 Stage Competitions · Cash Prizes
                  </div>
                </div>

                <div className="p-6 rounded-2xl bg-white border border-slate-200/90 shadow-xs hover:border-blue-500 hover:shadow-md transition-all space-y-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Code className="h-6 w-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-slate-900 font-['Outfit']">
                      Technical Hackathons &amp; Arenas
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      48-hour generative AI sprints, autonomous combat robotics arenas, zero-day capture-the-flag cyber challenges, and rapid full-stack deployments.
                    </p>
                  </div>
                  <div className="text-xs font-semibold text-blue-600 font-['Outfit']">
                    ₹3,50,000 Tech Bounty · Cloud Credits
                  </div>
                </div>

                <div className="p-6 rounded-2xl bg-white border border-slate-200/90 shadow-xs hover:border-violet-500 hover:shadow-md transition-all space-y-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-slate-900 font-['Outfit']">
                      Masterclasses &amp; Star Nights
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Hands-on PyTorch &amp; spatial UI workshops by research mentors, followed each dusk by national stand-up comedy and grand amphitheater Pronite concerts.
                    </p>
                  </div>
                  <div className="text-xs font-semibold text-violet-600 font-['Outfit']">
                    Live Headliners · Certified Labs
                  </div>
                </div>
              </div>
            </section>

            {/* =================================================================
                 SECTION 3: EVENTS AND COMPETITIONS
               ================================================================= */}
            <section id="fest-competitions" className="space-y-6 scroll-mt-24">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-4">
                <div>
                  <div className="text-xs font-bold tracking-widest text-amber-600 uppercase font-['Outfit']">
                    Competitions Catalog
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-['Outfit']">
                    Events &amp; Competitions
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600">
                    Filter by festival track or view personalized recommendations for your academic branch.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('events')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap font-['Outfit']"
                  >
                    <span>Full Interactive Calendar</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Segmented Track Filter Tabs */}
              <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 rounded-xl">
                {(
                  [
                    'All',
                    'Cultural',
                    'Technical',
                    'Workshops',
                    'Guest Performances',
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFestCategoryFilter(cat)}
                    className={`px-4 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap font-['Outfit'] ${
                      festCategoryFilter === cat
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {cat === 'All' ? 'All Competitions' : cat}
                  </button>
                ))}
              </div>

              {/* Live Events Grid */}
              {(() => {
                const filtered = events.filter((e) => {
                  if (festCategoryFilter === 'All') return true;
                  if (festCategoryFilter === 'Cultural') {
                    return (
                      e.category === 'Cultural' ||
                      e.category === 'Design' ||
                      e.tags.some((t) => /dance|music|band|drama|cultural|art|fashion/i.test(t))
                    );
                  }
                  if (festCategoryFilter === 'Technical') {
                    return ['AI/ML', 'Web Dev', 'Cyber Security', 'Robotics'].includes(e.category);
                  }
                  if (festCategoryFilter === 'Workshops') {
                    return (
                      /workshop|bootcamp|masterclass|hands-on/i.test(e.title) ||
                      e.tags.some((t) => /workshop|tutorial|masterclass|hands-on/i.test(t))
                    );
                  }
                  if (festCategoryFilter === 'Guest Performances') {
                    return (
                      /pronite|concert|night|star|comedy|edm|performance/i.test(e.title) ||
                      e.tags.some((t) => /pronite|concert|star|comedy/i.test(t))
                    );
                  }
                  return true;
                });

                if (filtered.length === 0) {
                  return (
                    <div className="p-12 text-center rounded-2xl bg-white border border-slate-200/90 space-y-3">
                      <div className="text-base font-bold text-slate-800 font-['Outfit']">
                        No live competitions currently match the "{festCategoryFilter}" track.
                      </div>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Organizers can publish inter-college events directly through the Organizer Console.
                      </p>
                      <button
                        type="button"
                        onClick={handleNavigateToPublishEvent}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors font-['Outfit']"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Publish Competition in this Category</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filtered.map((evt) => {
                      const isReg = registrations.some(
                        (r) =>
                          r.userId === activeStudent.uid &&
                          r.eventId === evt.eventId &&
                          r.status === 'registered'
                      );

                      return (
                        <article
                          key={evt.eventId}
                          className="group rounded-2xl border border-slate-200/90 bg-white overflow-hidden shadow-xs hover:border-slate-300 hover:shadow-md transition-all flex flex-col justify-between"
                        >
                          <div>
                            <EventMedia
                              category={evt.category}
                              imageKey={evt.imageKey}
                              bannerUrl={evt.bannerUrl}
                              title={evt.title}
                              className="h-48 w-full"
                            />

                            <div className="p-5 space-y-3">
                              {/* Metadata unboxed text with separators */}
                              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                <span className="font-semibold text-slate-800">
                                  {evt.college}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{evt.date}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums font-semibold text-slate-900">
                                  {evt.registrationFee === 0 ? 'Free Entry' : `₹${evt.registrationFee}`}
                                </span>
                              </div>

                              <h3 className="text-base font-bold text-slate-900 leading-snug line-clamp-2 font-['Outfit'] group-hover:text-amber-600 transition-colors">
                                <button
                                  type="button"
                                  onClick={() => handleInspectEvent(evt)}
                                  className="text-left"
                                >
                                  {evt.title}
                                </button>
                              </h3>

                              <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                                {evt.description}
                              </p>

                              <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-400">
                                <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                                <span className="truncate max-w-[200px]">{evt.venue}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{evt.registeredCount} joined</span>
                              </div>
                            </div>
                          </div>

                          <div className="p-5 pt-0 border-t border-slate-100 mt-2 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleInspectEvent(evt)}
                              className="text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap font-['Outfit']"
                            >
                              Inspect Details
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                isReg ? handleInspectEvent(evt) : handleRegisterForEvent(evt)
                              }
                              className={`px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap font-['Outfit'] ${
                                isReg
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-[#0f172a] text-white hover:bg-amber-500 hover:text-slate-950 shadow-xs'
                              }`}
                            >
                              {isReg ? 'Registered' : 'Quick Register'}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                );
              })()}
            </section>

            {/* =================================================================
                 SECTION 4: CULTURAL ACTIVITIES SPOTLIGHT
               ================================================================= */}
            <section className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-4">
                <div>
                  <div className="text-xs font-bold tracking-widest text-amber-600 uppercase font-['Outfit']">
                    Performing Arts
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-['Outfit']">
                    Cultural Showdowns &amp; Stage Battles
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600">
                    High-voltage musical battles, all-style choreography, dramatic monologues, and fashion runways.
                  </p>
                </div>
              </div>

              {(() => {
                const culturalEvents = events.filter((e) => e.category === 'Cultural');
                if (culturalEvents.length === 0) {
                  return (
                    <div className="p-8 text-center rounded-2xl bg-white border border-slate-200/90 space-y-3">
                      <Music className="h-8 w-8 text-amber-500 mx-auto" />
                      <div className="text-base font-bold text-slate-800 font-['Outfit']">
                        No cultural competitions published yet
                      </div>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Stage battles, dance face-offs, musical clashes, and fashion runways will appear here once approved by festival organizers.
                      </p>
                      <button
                        type="button"
                        onClick={handleNavigateToPublishEvent}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors font-['Outfit']"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Publish Cultural Event</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                    {culturalEvents.slice(0, 4).map((evt) => (
                      <div
                        key={evt.eventId}
                        className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs hover:border-amber-400 hover:shadow-md transition-all flex flex-col justify-between space-y-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs text-amber-600 font-semibold font-['Outfit']">
                            <span>{evt.category}</span>
                            <span className="font-mono text-slate-400 font-normal">{evt.date}</span>
                          </div>
                          <h3 className="text-base font-bold text-slate-900 font-['Outfit'] line-clamp-1">
                            {evt.title}
                          </h3>
                          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                            {evt.description}
                          </p>
                          <div className="text-[11px] text-slate-500 font-medium">
                            Venue: {evt.venue} · {evt.registrationFee === 0 ? 'Free Entry' : `₹${evt.registrationFee}`}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRegisterForEvent(evt)}
                          className="w-full py-2 text-xs font-bold text-slate-900 bg-amber-50 hover:bg-amber-100 rounded-xl transition-colors font-['Outfit'] text-center"
                        >
                          Register for Stage
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </section>

            {/* =================================================================
                 SECTION 5: TECHNICAL EVENTS SPOTLIGHT
               ================================================================= */}
            <section className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-4">
                <div>
                  <div className="text-xs font-bold tracking-widest text-amber-600 uppercase font-['Outfit']">
                    Engineering &amp; Code
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-['Outfit']">
                    Hackathons, Robotics &amp; Cyber Arenas
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600">
                    National-level coding marathons, autonomous combat bots, and cyber defense war-rooms.
                  </p>
                </div>
              </div>

              {(() => {
                const techEvents = events.filter((e) =>
                  ['AI/ML', 'Web Dev', 'Cyber Security', 'Robotics'].includes(e.category)
                );
                if (techEvents.length === 0) {
                  return (
                    <div className="p-8 text-center rounded-2xl bg-white border border-slate-200/90 space-y-3">
                      <Code className="h-8 w-8 text-blue-500 mx-auto" />
                      <div className="text-base font-bold text-slate-800 font-['Outfit']">
                        No technical competitions published yet
                      </div>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Hackathons, robotics tournaments, and cyber security challenges will appear here once submitted by organizers.
                      </p>
                      <button
                        type="button"
                        onClick={handleNavigateToPublishEvent}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors font-['Outfit']"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Publish Technical Event</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                    {techEvents.slice(0, 4).map((evt) => (
                      <div
                        key={evt.eventId}
                        className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs hover:border-blue-500 hover:shadow-md transition-all flex flex-col justify-between space-y-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs text-blue-600 font-semibold font-['Outfit']">
                            <span>{evt.category}</span>
                            <span className="font-mono text-slate-400 font-normal">{evt.date}</span>
                          </div>
                          <h3 className="text-base font-bold text-slate-900 font-['Outfit'] line-clamp-1">
                            {evt.title}
                          </h3>
                          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                            {evt.description}
                          </p>
                          <div className="text-[11px] text-slate-500 font-medium">
                            Venue: {evt.venue} · {evt.registrationFee === 0 ? 'Free Entry' : `₹${evt.registrationFee}`}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRegisterForEvent(evt)}
                          className="w-full py-2 text-xs font-bold text-slate-900 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors font-['Outfit'] text-center"
                        >
                          Register for Track
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </section>

            {/* =================================================================
                 SECTION 6: WORKSHOPS & MASTERCLASSES
               ================================================================= */}
            <section className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-4">
                <div>
                  <div className="text-xs font-bold tracking-widest text-amber-600 uppercase font-['Outfit']">
                    Skill Accelerators
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-['Outfit']">
                    Hands-On Workshops &amp; Masterclasses
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600">
                    Intensive masterclasses led by research scientists, industry architects, and design leaders.
                  </p>
                </div>
              </div>

              {(() => {
                const workshopEvents = events.filter((e) =>
                  /workshop|masterclass|bootcamp/i.test(e.title) ||
                  e.tags.some((t) => /workshop|masterclass|bootcamp/i.test(t)) ||
                  e.category === 'Design'
                );
                if (workshopEvents.length === 0) {
                  return (
                    <div className="p-8 text-center rounded-2xl bg-white border border-slate-200/90 space-y-3">
                      <Sparkles className="h-8 w-8 text-violet-500 mx-auto" />
                      <div className="text-base font-bold text-slate-800 font-['Outfit']">
                        No workshops or masterclasses announced yet
                      </div>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Intensive hands-on labs and mentor-led workshops will appear here as soon as organizers schedule them.
                      </p>
                      <button
                        type="button"
                        onClick={handleNavigateToPublishEvent}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors font-['Outfit']"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Publish Masterclass</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {workshopEvents.slice(0, 3).map((evt) => (
                      <div
                        key={evt.eventId}
                        className="p-6 rounded-2xl bg-white border border-slate-200/90 shadow-xs hover:border-violet-500 hover:shadow-md transition-all flex flex-col justify-between space-y-5"
                      >
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-violet-600 font-['Outfit']">
                            {evt.category} Masterclass
                          </div>
                          <h3 className="text-lg font-bold text-slate-900 font-['Outfit'] line-clamp-1">
                            {evt.title}
                          </h3>
                          <div className="text-xs text-slate-500 font-medium">
                            Organized by {evt.organizerName} · {evt.college}
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed pt-1 line-clamp-2">
                            {evt.description}
                          </p>
                          <div className="pt-2 text-[11px] text-slate-500 flex items-center gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            <span>{evt.venue} · {evt.registrationFee === 0 ? 'Free Entry' : `₹${evt.registrationFee}`}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRegisterForEvent(evt)}
                          className="w-full py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-violet-700 rounded-xl transition-colors font-['Outfit'] text-center"
                        >
                          Reserve Masterclass Seat
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </section>

            {/* =================================================================
                 SECTION 7: GUEST PERFORMANCES (STAR NIGHT & PRONITE - ADMIN CONTROLLED)
               ================================================================= */}
            {sectionVisibility.starlitArena && (
              <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-[#0c0a1e] via-[#120d2b] to-[#1a113d] text-white p-8 sm:p-12 shadow-xl">
                <div className="absolute top-0 right-0 w-96 h-96 rounded-full bg-violet-600/20 blur-3xl pointer-events-none" />
                <div className="absolute bottom-0 left-0 w-96 h-96 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />

                <div className="relative z-10 space-y-8">
                  <div className="max-w-2xl space-y-2">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/20 text-violet-300 text-xs font-semibold font-['Outfit']">
                      <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                      <span>Starlit Arena · Guest Performances</span>
                    </div>
                    <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white font-['Outfit']">
                      Star Nights &amp; Pronite Concerts
                    </h2>
                    <p className="text-sm text-slate-300 leading-relaxed font-light">
                      Every evening after the competitions wrap, the festival amphitheater ignites with national headlining bands, high-energy electronic music, and acclaimed stand-up comedians.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="p-6 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs space-y-4 hover:border-amber-400/50 transition-all">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-400 font-['Outfit']">
                        Grand Finale · Night 3
                      </div>
                      <h3 className="text-xl font-bold text-white font-['Outfit']">
                        Pronite Live Concert
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed font-light">
                        National indie-rock headliners with massive live festival production, laser arrays, and 10,000+ student voices singing in unison.
                      </p>
                      <div className="text-xs text-slate-400 font-mono">
                        Nov 20 · 7:30 PM · Central Amphitheater
                      </div>
                    </div>

                    <div className="p-6 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs space-y-4 hover:border-violet-400/50 transition-all">
                      <div className="text-xs font-bold uppercase tracking-wider text-violet-400 font-['Outfit']">
                        Sunset Beat · Night 2
                      </div>
                      <h3 className="text-xl font-bold text-white font-['Outfit']">
                        Campus EDM Sunburn Session
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed font-light">
                        High-voltage electronic sets, visual projection mapping, and bass-heavy anthems celebrating collegiate freedom and rhythm.
                      </p>
                      <div className="text-xs text-slate-400 font-mono">
                        Nov 19 · 6:00 PM · Open Arena Ground
                      </div>
                    </div>

                    <div className="p-6 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs space-y-4 hover:border-amber-400/50 transition-all">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-400 font-['Outfit']">
                        Comedy Special · Night 1
                      </div>
                      <h3 className="text-xl font-bold text-white font-['Outfit']">
                        Laugh Riot: Campus Standup
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed font-light">
                        Two hours of unfiltered laughter with India's most popular viral campus stand-up comedians and opening student comedy finalists.
                      </p>
                      <div className="text-xs text-slate-400 font-mono">
                        Nov 18 · 7:00 PM · Main Auditorium
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-white/10">
                    <div className="text-xs text-slate-300">
                      <span className="font-semibold text-white">Entry Pass Note:</span> All registered students with valid College IDs receive entry. Front-pit access is included with VIP Passes.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const pronite = events.find((e) => /pronite|concert/i.test(e.title)) || events[0];
                        if (pronite) handleRegisterForEvent(pronite);
                        else setActiveTab('events');
                      }}
                      className="px-5 py-2.5 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors font-['Outfit'] whitespace-nowrap"
                    >
                      Claim Star Night Pass
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* =================================================================
                 SECTION 8: EVENT SCHEDULE (3-DAY FESTIVAL TIMELINE)
               ================================================================= */}
            <section className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-4">
                <div>
                  <div className="text-xs font-bold tracking-widest text-amber-600 uppercase font-['Outfit']">
                    Festival Schedule
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-['Outfit']">
                    3 Days of Non-Stop Campus Action
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600">
                    Browse the official festival schedule by day. Synchronize with your team and never miss a stage.
                  </p>
                </div>

                {/* Day Switcher Segmented Control */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                  {[1, 2, 3].map((dayNum) => (
                    <button
                      key={dayNum}
                      type="button"
                      onClick={() => setFestScheduleDay(dayNum as 1 | 2 | 3)}
                      className={`px-4 py-2 text-xs font-bold rounded-lg transition-all font-['Outfit'] whitespace-nowrap ${
                        festScheduleDay === dayNum
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      Day {dayNum} (Nov {17 + dayNum})
                    </button>
                  ))}
                </div>
              </div>

              {/* Day Timeline Cards */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="text-sm font-bold text-slate-900 font-['Outfit']">
                    {festScheduleDay === 1 && 'Day 1 (Wednesday, Nov 18, 2026) — Inauguration, AI Hackathon & Comedy'}
                    {festScheduleDay === 2 && 'Day 2 (Thursday, Nov 19, 2026) — Battles, RoboWars & EDM Arena'}
                    {festScheduleDay === 3 && 'Day 3 (Friday, Nov 20, 2026) — Grand Pitches, Fashion & Pronite Concert'}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-500">
                    Gates open 8:30 AM Daily
                  </div>
                </div>

                {(() => {
                  if (events.length === 0) {
                    return (
                      <div className="py-12 text-center space-y-2">
                        <Calendar className="h-8 w-8 text-amber-500 mx-auto" />
                        <div className="text-sm font-bold text-slate-800 font-['Outfit']">
                          No schedule published for Day {festScheduleDay} yet
                        </div>
                        <p className="text-xs text-slate-500 max-w-sm mx-auto">
                          Once festival events and stage timings are published by organizers, the daily timeline will display here automatically.
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div className="divide-y divide-slate-100">
                      {events.map((evt, i) => (
                        <div
                          key={evt.eventId || i}
                          className="py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/80 px-2 rounded-lg transition-colors"
                        >
                          <div className="flex items-start gap-4">
                            <div className="text-xs font-mono tabular-nums font-semibold text-slate-700 min-w-[130px] shrink-0 pt-0.5">
                              {evt.date}
                            </div>
                            <div>
                              <div className="text-sm font-bold text-slate-900 font-['Outfit']">
                                {evt.title}
                              </div>
                              <div className="text-xs text-slate-500">
                                {evt.venue} · {evt.college}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="text-xs font-semibold text-amber-700 font-['Outfit']">
                              {evt.category}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleInspectEvent(evt)}
                              className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950 border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors font-['Outfit']"
                            >
                              Details
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </section>

            {/* =================================================================
                 SECTION 9: GALLERY (FEST MOMENTS & HIGHLIGHTS)
               ================================================================= */}
            <section className="space-y-6">
              <div className="max-w-2xl space-y-1">
                <div className="text-xs font-bold tracking-widest text-amber-600 uppercase font-['Outfit']">
                  Campus Moments
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-['Outfit']">
                  Glimpses of Careerra Spirit
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  Unforgettable flashes of pure collegiate energy, stage spotlights, late-night code, and crowd roars.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    img: HERO_BANNER_SRC,
                    title: 'Hackathon War Room',
                    desc: 'Teams architecting AI agents at 2:00 AM in the Innovation Hall.',
                  },
                  {
                    img: AI_ROBOTICS_IMG,
                    title: 'Robotics Combat Pit',
                    desc: 'Engineers tuning drive motors before the steel arena face-off.',
                  },
                  {
                    img: DESIGN_CULTURAL_IMG,
                    title: 'Stage Lights & Performing Arts',
                    desc: 'Dancers and acoustic musicians under warm amphitheater lighting.',
                  },
                  {
                    img: HERO_BANNER_SRC,
                    title: 'Starlit Arena Crowd',
                    desc: 'Over 10,000 phone flashlights illuminating the open campus night sky.',
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="group relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/90 shadow-xs h-60 flex flex-col justify-end"
                  >
                    <img
                      src={item.img}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 opacity-80"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent" />
                    <div className="relative z-10 p-4 space-y-1">
                      <div className="text-sm font-bold text-white font-['Outfit']">
                        {item.title}
                      </div>
                      <p className="text-xs text-slate-300 line-clamp-2 font-light">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* =================================================================
                 SECTION 10: SPONSORS AND PARTNERS (ADMIN CONTROLLED)
               ================================================================= */}
            {sectionVisibility.innovationEcosystem && (
              <section className="space-y-6">
                <div className="max-w-2xl space-y-1">
                  <div className="text-xs font-bold tracking-widest text-amber-600 uppercase font-['Outfit']">
                    Innovation Ecosystem
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-['Outfit']">
                    Official Partners &amp; Sponsors
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Supported by world-class technology leaders and campus community champions.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                  {[
                    { name: 'Google Cloud', tier: 'Title Cloud Partner' },
                    { name: 'GitHub Education', tier: 'Developer Ecosystem' },
                    { name: 'Red Bull Campus', tier: 'Energy Partner' },
                    { name: 'Spotify Campus', tier: 'Sound & Music Partner' },
                    { name: 'Intel Student Dev', tier: 'Hardware Sponsor' },
                    { name: 'AWS Student Hub', tier: 'Compute Credits' },
                  ].map((sponsor, idx) => (
                    <div
                      key={idx}
                      className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs hover:border-slate-300 hover:shadow-md transition-all text-center flex flex-col justify-center items-center space-y-1.5"
                    >
                      <div className="text-sm font-black text-slate-900 tracking-tight font-['Outfit']">
                        {sponsor.name}
                      </div>
                      <div className="text-[10px] text-amber-700 font-medium uppercase tracking-wide">
                        {sponsor.tier}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* =================================================================
                 SECTION 11: REGISTRATION & FEST PASSES (ADMIN CONTROLLED)
               ================================================================= */}
            {sectionVisibility.entryPasses && (
              <section className="space-y-6">
                <div className="max-w-2xl space-y-1">
                  <div className="text-xs font-bold tracking-widest text-amber-600 uppercase font-['Outfit']">
                    Entry Passes
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-['Outfit']">
                    Secure Your Festival Pass
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Select your festival entry tier. Digital QR passes are generated instantly upon registration.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Free General Pass */}
                  <div className="p-7 rounded-2xl bg-white border border-slate-200/90 shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between space-y-6">
                    <div className="space-y-3">
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-500 font-['Outfit']">
                        Student Visitor
                      </div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-black text-slate-900 font-['Outfit']">Free</span>
                        <span className="text-xs text-slate-500">/ with College ID</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        General campus entry, exhibitions, sponsor tech booths, cultural spectator access, and food carnival.
                      </p>
                      <ul className="space-y-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          <span>Access to campus grounds &amp; expo</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          <span>Spectator entry for open stage prelims</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          <span>Sponsor giveaways &amp; hack showcases</span>
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (!currentUser) {
                          setAuthModalMode('signup');
                          setAuthModalPreferRole('student');
                          setIsAuthModalOpen(true);
                        } else {
                          showToast('Your student account already grants complimentary campus visitor access!');
                        }
                      }}
                      className="w-full py-3 text-xs font-bold text-slate-900 border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors font-['Outfit'] text-center"
                    >
                      {currentUser ? 'Visitor Access Active' : 'Get Free Student Pass'}
                    </button>
                  </div>

                  {/* Competition Pass */}
                  <div className="p-7 rounded-2xl bg-slate-950 text-white border border-amber-500/50 shadow-lg relative flex flex-col justify-between space-y-6">
                    <div className="absolute top-4 right-4 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider font-['Outfit']">
                      Recommended
                    </div>

                    <div className="space-y-3">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-400 font-['Outfit']">
                        All-Access Competitor
                      </div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-black text-white font-['Outfit']">₹350</span>
                        <span className="text-xs text-slate-400">/ participant</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed font-light">
                        Full participation entry to all technical hackathons, robotics wars, cultural dance/music clashes, and official workshops.
                      </p>
                      <ul className="space-y-2 text-xs text-slate-300 pt-2 border-t border-white/10">
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-amber-400 shrink-0" />
                          <span>Direct participation in ₹5L+ competitions</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-amber-400 shrink-0" />
                          <span>Official Careerra Fest Kit &amp; Badges</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-amber-400 shrink-0" />
                          <span>Verified certificates of participation</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-amber-400 shrink-0" />
                          <span>General amphitheater concert seating</span>
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (events.length > 0) handleRegisterForEvent(events[0]);
                        else setActiveTab('events');
                      }}
                      className="w-full py-3 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 rounded-xl transition-all shadow-md font-['Outfit'] text-center"
                    >
                      Register as Competitor
                    </button>
                  </div>

                  {/* VIP Pronite Pass */}
                  <div className="p-7 rounded-2xl bg-white border border-slate-200/90 shadow-xs hover:border-slate-300 transition-all flex flex-col justify-between space-y-6">
                    <div className="space-y-3">
                      <div className="text-xs font-bold uppercase tracking-wider text-violet-600 font-['Outfit']">
                        VIP Star Night Pass
                      </div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-black text-slate-900 font-['Outfit']">₹600</span>
                        <span className="text-xs text-slate-500">/ all 3 nights</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        All competitor privileges plus reserved front-stage pit access for Star Night, EDM Sunset Arena, and artist meet &amp; greet draws.
                      </p>
                      <ul className="space-y-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-violet-600 shrink-0" />
                          <span>Priority front-row amphitheater pit entry</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-violet-600 shrink-0" />
                          <span>Fast-track gate check-in &amp; wristband</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-violet-600 shrink-0" />
                          <span>All competition access included</span>
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const pronite = events.find((e) => /pronite|concert/i.test(e.title)) || events[0];
                        if (pronite) handleRegisterForEvent(pronite);
                        else setActiveTab('events');
                      }}
                      className="w-full py-3 text-xs font-bold text-white bg-slate-900 hover:bg-violet-700 rounded-xl transition-colors font-['Outfit'] text-center"
                    >
                      Get VIP Concert Pass
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* =================================================================
                 SECTION 12: CONTACT US & CAMPUS HELPDESK
               ================================================================= */}
            <section className="space-y-6">
              <div className="max-w-2xl space-y-1">
                <div className="text-xs font-bold tracking-widest text-amber-600 uppercase font-['Outfit']">
                  Support &amp; FAQ
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-['Outfit']">
                  Campus Helpdesk &amp; FAQs
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  Have questions about event rules, accommodation, or transportation? Reach out to our student convenors.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Contact Card */}
                <div className="lg:col-span-5 p-7 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-6">
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-slate-900 font-['Outfit']">
                      Fest Organizing Committee
                    </h3>
                    <p className="text-xs text-slate-600">
                      Careerra Student Council &amp; Faculty Advisory Board
                    </p>
                  </div>

                  <div className="space-y-3.5 text-xs text-slate-700 border-t border-slate-100 pt-4">
                    <div className="flex items-start gap-3">
                      <MapPin className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold text-slate-900">Campus Address</div>
                        <div className="text-slate-500">Central Innovation Quadrangle, Main Campus, Powai, Mumbai 400076</div>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Clock className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold text-slate-900">Helpdesk Timings</div>
                        <div className="text-slate-500">9:00 AM – 9:00 PM IST (Mon – Sun)</div>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Users className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold text-slate-900">Student Convenors</div>
                        <div className="text-slate-500">Arjun Mehta (+91 98765 43210) · Priya Sen (+91 98111 22334)</div>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Ticket className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold text-slate-900">Official Fest Inquiries</div>
                        <div className="text-slate-500 font-mono">fest2026@careerra.edu</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* FAQ Accordion */}
                <div className="lg:col-span-7 space-y-3">
                  {[
                    {
                      q: 'Who is eligible to participate in Careerra 2026 competitions?',
                      a: 'Undergraduate and postgraduate students enrolled in any recognized college or university with a valid student ID card are eligible. Most events are open across all branches, while technical tracks specify minimal academic criteria.',
                    },
                    {
                      q: 'How does digital QR payment and pass verification work?',
                      a: 'When you register for a paid event, a standard UPI QR code is generated. You can complete payment via any UPI app and enter the transaction reference to instantly secure verified registration status in the system.',
                    },
                    {
                      q: 'Is accommodation provided for outstation participants?',
                      a: 'Yes! Subsidized campus hostel accommodation is available on a first-come, first-served basis for teams traveling more than 100 km. Contact our travel desk after completing competition registration.',
                    },
                    {
                      q: 'Can students register for multiple competitions across tracks?',
                      a: 'Yes, as long as schedules do not conflict. You can participate in morning hackathons, afternoon dance battles, and evening Pronite concerts.',
                    },
                    {
                      q: 'Are on-the-spot registrations allowed on fest days?',
                      a: 'Limited on-spot registrations will be open at the Central Registration Booth for informal events, but flagship hackathons and dance showdowns require advance online registration.',
                    },
                  ].map((faq, index) => {
                    const isOpen = openFaqIndex === index;
                    return (
                      <div
                        key={index}
                        className="rounded-xl border border-slate-200/90 bg-white overflow-hidden shadow-xs transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                          className="w-full p-4.5 text-left flex items-center justify-between gap-4 font-['Outfit'] font-bold text-sm text-slate-900 hover:text-amber-600 transition-colors"
                        >
                          <span>{faq.q}</span>
                          <span className="shrink-0 text-slate-400">
                            {isOpen ? (
                              <ChevronUp className="h-4 w-4 text-amber-600" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </span>
                        </button>
                        {isOpen && (
                          <div className="px-4.5 pb-4 text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-3">
                            {faq.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ===================================================================
             TAB 2: ALL EVENTS (All Published Events, Search & Calendar)
           =================================================================== */}
        {activeTab === 'events' && (
          <div className="space-y-6">
            <div className="border-b border-slate-200 pb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  All Published Events
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Browse every published inter-college event, hackathon, workshop, and fest across all colleges.
                </p>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600">
                Showing {filteredEvents.length} of {publishedEvents.length} published events
              </div>
            </div>

            {/* Search & Filter Controls Bar */}
            <div className="border border-slate-200 bg-white rounded-lg p-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                {/* Search Input */}
                <div className="md:col-span-6 relative">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search events by title, college, category, or skill tag..."
                    className="w-full rounded-lg border border-slate-300 pl-10 pr-4 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                {/* Host College Selector */}
                <div className="md:col-span-3">
                  <select
                    aria-label="Filter by Host College"
                    value={collegeFilter}
                    onChange={(e) => setCollegeFilter(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
                  >
                    {uniqueColleges.map((col) => (
                      <option key={col} value={col}>
                        {col === 'All' ? 'All Colleges' : col}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Customize Profile Interests Button */}
                <div className="md:col-span-3 flex items-center">
                  <button
                    type="button"
                    onClick={() => setActiveTab('profile')}
                    className="w-full px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Edit Profile Interests &amp; Skills</span>
                  </button>
                </div>
              </div>

              {/* Interactive Category Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {(['All', ...publishedCategories] as ('All' | EventCategory)[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      categoryFilter === cat
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat === 'All'
                      ? `All Categories (${publishedEvents.length})`
                      : cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Visual Calendar + Grid/List View Component */}
            {filteredEvents.length === 0 ? (
              <div className="border border-slate-200 bg-white rounded-lg p-12 text-center space-y-4">
                <p className="text-base font-semibold text-slate-800">
                  {publishedEvents.length === 0
                    ? 'No college events have been published yet.'
                    : 'No published events match your current search or filter criteria.'}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {publishedEvents.length === 0
                    ? 'Published events from organizers and college websites will appear here immediately.'
                    : 'Try resetting your search filters to see all published events.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {publishedEvents.length === 0 ? (
                    currentUser?.role === 'organizer' || currentUser?.role === 'admin' ? (
                      <button
                        type="button"
                        onClick={handleNavigateToPublishEvent}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Publish New Event</span>
                      </button>
                    ) : null
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCategoryFilter('All');
                        setCollegeFilter('All');
                        setOnlyEligibleFilter(false);
                      }}
                      className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <EventCalendarView
                events={filteredEvents}
                activeStudent={activeStudent}
                registrations={registrations}
                recommendationByEventId={recommendationByEventId}
                displayMode={eventsDisplayMode}
                onDisplayModeChange={setEventsDisplayMode}
                onInspectEvent={handleInspectEvent}
                onRegisterForEvent={handleRegisterForEvent}
              />
            )}
          </div>
        )}

        {/* ===================================================================
             TAB 3: RECOMMENDATIONS
           =================================================================== */}
        {activeTab === 'recommendations' && (
          <div className="space-y-8">
            {/* Header */}
            <div className="border-b border-slate-200 pb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  Personalized Event Recommendations
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Events personalised to your profile � your branch, year, interests, skills and past events are used to rank the best-fit opportunities for you.
                </p>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <label className="font-medium text-slate-600">Show:</label>
                <select
                  value={topNLimit}
                  onChange={(e) => setTopNLimit(Number(e.target.value))}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono tabular-nums text-xs text-slate-900"
                >
                  <option value={5}>Top 5</option>
                  <option value={10}>Top 10 (Default)</option>
                  <option value={15}>Top 15</option>
                </select>
              </div>
            </div>

            
            {/* Interactive Interest & Profile Controls */}
            <div className="border border-slate-200 bg-white rounded-lg p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Your Recommendation Preferences — {activeStudent.displayName} ({activeStudent.branch})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Select your preferred categories below to customize your event recommendations.
                  </p>
                </div>

                {!currentUser && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthModalMode('signup');
                      setIsAuthModalOpen(true);
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors"
                  >
                    Sign Up to Save Preferences
                  </button>
                )}
              </div>

              {/* Interest Category Toggle Buttons */}
              <div className="space-y-2 border-t border-slate-100 pt-4">
                <div className="text-xs font-semibold text-slate-700">
                  Preferred Interest Categories:
                </div>
                <div className="flex flex-wrap gap-2">
                  {EVENT_CATEGORIES.map((cat) => {
                    const isSelected = activeStudent.interests.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => handleToggleInterest(cat)}
                        className={`px-3.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                          isSelected
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {isSelected ? `✓ ${cat}` : `+ ${cat}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Skills Summary */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600">
                <div>
                  <span className="font-semibold text-slate-800">Active Skills: </span>
                  <span>{activeStudent.skills.join(' · ')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className="font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap"
                >
                  Edit Full Skills &amp; Branch →
                </button>
              </div>
            </div>

            {/* Ranked Recommendations List */}
            <div className="space-y-4">
              {isComputingRecs && (
                <div className="text-xs font-mono text-slate-500">
                  Updating recommendations...
                </div>
              )}

              {recommendationsError ? (
                <div className="border border-amber-300 bg-amber-50 rounded-lg p-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-amber-900">Personalised recommendations are unavailable</p>
                  <p className="text-xs text-amber-800">{(recommendationsError as Error).message}</p>
                </div>
              ) : isLoadingRecs ? (
                <div className="border border-slate-200 bg-white rounded-lg p-10 text-center text-xs font-mono text-slate-500">
                  Analysing events for your profile...
                </div>
              ) : recommendations.length === 0 ? (
                <div className="border border-slate-200 bg-white rounded-lg p-10 text-center space-y-3">
                  <p className="text-sm font-semibold text-slate-800">
                    {events.length === 0
                      ? 'No events have been published yet.'
                      : 'No events match your current profile preferences.'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {events.length === 0
                      ? 'Publish a new event in the Organizer Console to see personalized recommendations in action.'
                      : 'Select additional interest categories above or update your academic branch in Profile.'}
                  </p>
                  <button
                    type="button"
                    onClick={handleNavigateToPublishEvent}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Publish Event in Organizer Console</span>
                  </button>
                </div>
              ) : (
                recommendations.map((rec, index) => {
                  const isReg = registrations.some(
                    (r) =>
                      r.userId === activeStudent.uid &&
                      r.eventId === rec.event.eventId &&
                      r.status === 'registered'
                  );

                  return (
                    <article
                      key={rec.event.eventId}
                      className="border border-slate-200 bg-white rounded-lg p-6 transition-colors hover:border-slate-300"
                    >
                      <div className="flex flex-col lg:flex-row gap-6 justify-between">
                        <div className="space-y-3 flex-1">
                          {/* Rank + Unboxed Metadata Line */}
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono tabular-nums font-bold text-slate-900">
                              #{String(index + 1).padStart(2, '0')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-800">
                              {rec.event.category}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{rec.event.college}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">Event: {rec.event.date}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-amber-700">
                              Deadline: {rec.event.deadline}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-medium ${
                                rec.isEligible ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {rec.isEligible
                                ? 'Eligible for Your Profile'
                                : rec.ineligibilityReason}
                            </span>
                          </div>

                          {/* Title */}
                          <h3 className="text-lg font-bold text-slate-900">
                            <button
                              type="button"
                              onClick={() => handleInspectEvent(rec.event)}
                              className="text-left hover:text-blue-600 transition-colors"
                            >
                              {rec.event.title}
                            </button>
                          </h3>

                          <p className="text-sm text-slate-600 leading-relaxed">
                            {rec.event.description}
                          </p>

                          {/* Explainable Reason Callout Below Card Content */}
                          <div className="border-l-2 border-blue-600 bg-slate-50 pl-4 pr-4 py-3 space-y-1.5">
                            <div className="text-sm font-semibold text-slate-900">
                              {rec.primaryReason}
                            </div>
                            {rec.secondaryReasons.length > 0 && (
                              <div className="text-xs text-slate-600">
                                Supporting signals: {rec.secondaryReasons.join(' · ')}
                              </div>
                            )}
                            <div className="text-xs text-slate-500">
                              <span className="font-medium text-slate-700">
                                Relevant Topics &amp; Tags:{' '}
                              </span>
                              <span>{rec.score.extractedKeywords.join(' · ')}</span>
                            </div>
                            <RankBertBreakdown score={rec.score} />
                          </div>
                        </div>

                        {/* Right Column: Match Summary + Actions */}
                        <div className="lg:w-64 shrink-0 flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-slate-200 pt-4 lg:pt-0 lg:pl-6 space-y-4">
                          <div className="space-y-2">
                            <div className="flex items-baseline justify-between">
                              <span className="text-xs text-slate-500">Preference Match</span>
                              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                                {(rec.score.finalScore * 100).toFixed(0)}%
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 border-t border-slate-100 pt-2">
                              {rec.event.registrationFee === 0
                                ? 'Free Entry'
                                : `Fee: ₹${rec.event.registrationFee}`}{' '}
                              · {rec.event.registeredCount} registered
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => handleInspectEvent(rec.event)}
                              className="flex-1 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors text-center whitespace-nowrap"
                            >
                              View Details
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                isReg
                                  ? handleInspectEvent(rec.event)
                                  : handleRegisterForEvent(rec.event)
                              }
                              className={`flex-1 px-3 py-2 text-xs font-semibold rounded-lg transition-colors text-center whitespace-nowrap ${
                                isReg
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-slate-900 text-white hover:bg-slate-800'
                              }`}
                            >
                              {isReg ? 'Registered' : 'Register'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ===================================================================
             TAB 4: DASHBOARD
           =================================================================== */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {currentUser?.role === 'admin' ? (
              <AdminPanel
                currentUser={currentUser}
                events={events}
                users={directoryUsers}
                registrations={registrations}
                sectionVisibility={sectionVisibility}
                onUpdateSectionVisibility={handleUpdateSectionVisibility}
                onModerateEvent={handleModerateEvent}
                onDeleteEvent={handleDeleteEvent}
                onChangeUserRole={handleChangeUserRole}
                onVerifyOrganizer={handleVerifyOrganizer}
                onMarkAttendance={handleMarkAttendance}
                onUpdateRegistrationStatus={handleUpdateRegistrationStatus}
                onUpdateUserProfile={handleAdminUpdateUserProfile}
                onDeleteUser={handleAdminDeleteUser}
                onCreateStudent={handleAdminCreateStudent}
                onScrapeEvents={handleScrapeEvents}
              />
            ) : currentUser?.role === 'organizer' ? (
              <OrganizerDashboard
                currentUser={activeStudent}
                events={events}
                registrations={registrations}
                interactions={interactions}
                onSaveEvent={handleSaveOrganizerEvent}
                onDeleteEvent={handleDeleteEvent}
                onMarkAttendance={handleMarkAttendance}
                onUpdateRegistrationStatus={handleUpdateRegistrationStatus}
                onVerifyOrganizer={handleVerifyOrganizer}
              />
            ) : (
              <div className="space-y-8">
                {!currentUser && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-blue-600 shrink-0" />
                      <span>
                        Viewing Student Dashboard in preview mode. Log in to your account to track your personal registrations, attendance badges, and participation records.
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthModalMode('login');
                          setIsAuthModalOpen(true);
                        }}
                        className="px-3 py-1.5 bg-blue-600 text-white font-semibold rounded-md hover:bg-blue-700 transition-colors"
                      >
                        Log In
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthModalMode('signup');
                          setIsAuthModalOpen(true);
                        }}
                        className="px-3 py-1.5 bg-white text-blue-800 border border-blue-300 font-semibold rounded-md hover:bg-blue-100 transition-colors"
                      >
                        Sign Up
                      </button>
                    </div>
                  </div>
                )}
                <div className="border-b border-slate-200 pb-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <UserAvatar
                      displayName={activeStudent.displayName}
                      photoUrl={activeStudent.photoUrl}
                      size="lg"
                    />
                    <div>
                      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                        Student Dashboard — {activeStudent.displayName}
                      </h1>
                      <p className="mt-1 text-sm text-slate-600">
                        {activeStudent.college} · {activeStudent.branch} · Year {activeStudent.year} · CGPA{' '}
                        <span className="font-mono tabular-nums">{activeStudent.cgpa.toFixed(1)}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('recommendations')}
                      className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      Explore Recommendations
                    </button>
                  </div>
                </div>

                {/* Student Summary Metrics */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="border border-slate-200 bg-white rounded-lg p-5">
                    <div className="text-xs text-slate-500">Active Event Registrations</div>
                    <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                      {
                        activeStudentRegistrations.filter((r) => r.status === 'registered')
                          .length
                      }
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Direct inter-college confirmations
                    </div>
                  </div>

                  <div className="border border-slate-200 bg-white rounded-lg p-5">
                    <div className="text-xs text-slate-500">Profile-Matched Events</div>
                    <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                      {recommendations.length}
                    </div>
                    <div className="mt-1 text-xs text-emerald-700">
                      Tailored to {activeStudent.interests.join(' & ') || 'your branch'}
                    </div>
                  </div>

                  <div className="border border-slate-200 bg-white rounded-lg p-5">
                    <div className="text-xs text-slate-500">Tracked Activity Signals</div>
                    <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                      {interactions.filter((i) => i.userId === activeStudent.uid).length}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Views, clicks &amp; registrations logged
                    </div>
                  </div>
                </div>

                {/* Registered Events Table */}
                <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        My Event Registrations
                      </h2>
                      <p className="text-xs text-slate-500">
                        Manage your confirmed inter-college event registrations
                      </p>
                    </div>
                  </div>

                  {activeStudentRegistrations.length === 0 ? (
                    <div className="p-8 text-center space-y-3">
                      <p className="text-sm font-medium text-slate-700">
                        You have not registered for any events yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('events')}
                        className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                      >
                        Browse Events
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                            <th className="py-3 px-4">Event Title</th>
                            <th className="py-3 px-4">Category</th>
                            <th className="py-3 px-4">QR Fee Payment &amp; UTR</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-sm">
                          {activeStudentRegistrations.map((reg) => {
                            const evt = events.find((e) => e.eventId === reg.eventId);
                            return (
                              <tr key={reg.registrationId} className="hover:bg-slate-50">
                                <td className="py-3.5 px-4 font-semibold text-slate-900">
                                  {reg.eventTitle}
                                </td>
                                <td className="py-3.5 px-4 text-xs text-slate-600">
                                  {reg.eventCategory}
                                </td>
                                <td className="py-3.5 px-4 text-xs font-mono tabular-nums">
                                  <span className="font-semibold text-emerald-700">
                                    {reg.paymentStatus === 'paid' || (reg.amountPaid && reg.amountPaid > 0)
                                      ? `PAID ₹${reg.amountPaid ?? 0}`
                                      : 'FREE (₹0)'}
                                  </span>
                                  {reg.transactionId && (
                                    <span className="text-slate-500"> · {reg.transactionId}</span>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 text-xs font-medium">
                                  <span
                                    className={
                                      reg.status === 'registered'
                                        ? 'text-emerald-700'
                                        : reg.status === 'attended'
                                        ? 'text-blue-700'
                                        : 'text-red-700'
                                    }
                                  >
                                    {reg.status.toUpperCase()}
                                  </span>
                                </td>
                                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                  {evt && (
                                    <button
                                      type="button"
                                      onClick={() => handleInspectEvent(evt)}
                                      className="px-3 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-100"
                                    >
                                      View Event
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Recent Interaction Activity */}
                <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200">
                    <h2 className="text-base font-bold text-slate-900">
                      Recent Activity Log
                    </h2>
                    <p className="text-xs text-slate-500">
                      Your recent event views, registrations, and feedback interactions
                    </p>
                  </div>
                  {interactions.filter((i) => i.userId === activeStudent.uid).length === 0 ? (
                    <div className="p-6 text-xs text-slate-500">
                      Click on any event card or register to record activity signals.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 text-xs">
                      {interactions
                        .filter((i) => i.userId === activeStudent.uid)
                        .slice(0, 8)
                        .map((intItem) => {
                          const evt = events.find((e) => e.eventId === intItem.eventId);
                          return (
                            <div
                              key={intItem.interactionId}
                              className="px-6 py-3 flex items-center justify-between"
                            >
                              <div>
                                <span className="font-mono uppercase font-semibold text-slate-800">
                                  [{intItem.type}]
                                </span>{' '}
                                <span className="text-slate-700">
                                  {evt ? evt.title : intItem.eventId}
                                </span>
                              </div>
                              <span className="font-mono tabular-nums text-slate-400">
                                {typeof intItem.timestamp === 'string'
                                  ? intItem.timestamp.slice(0, 19).replace('T', ' ')
                                  : 'Recorded'}
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
             TAB 5: PROFILE (Academic & Skill Profile Editor + Profile Photo)
           =================================================================== */}
        {activeTab === 'profile' && (
          <div className="max-w-4xl mx-auto space-y-8">
            <div className="border-b border-slate-200 pb-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {currentUser && (
                  <UserAvatar
                    displayName={currentUser.displayName}
                    photoUrl={currentUser.photoUrl}
                    size="lg"
                  />
                )}
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    Academic &amp; Skill Profile Configuration
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    Manage your profile photo, institutional details, preferred event categories, and technical skills.
                  </p>
                </div>
              </div>

              {currentUser?.role !== 'organizer' && currentUser?.role !== 'admin' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('recommendations')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  View Updated Recommendations →
                </button>
              )}
            </div>

            {!currentUser ? (
              <div className="border border-slate-200 bg-white rounded-lg p-10 text-center space-y-4">
                <h2 className="text-base font-bold text-slate-900">
                  Sign in or create an account to manage your profile
                </h2>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Create a Student Account or College Organizer account to upload a profile photo and configure your academic branch, CGPA, preferred event categories, and skills.
                </p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthModalMode('signup');
                      setIsAuthModalOpen(true);
                    }}
                    className="px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                  >
                    Create Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthModalMode('login');
                      setIsAuthModalOpen(true);
                    }}
                    className="px-5 py-2.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    Log In
                  </button>
                </div>
              </div>
            ) : (
              <div className="border border-slate-200 bg-white rounded-lg p-6 sm:p-8 space-y-6">
                {Object.keys(profileErrors).some((k) => Boolean(profileErrors[k])) && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                    <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                    <span>Please resolve the highlighted validation errors before saving.</span>
                  </div>
                )}

                <form onSubmit={handleSaveValidatedProfile} noValidate className="space-y-6">
                  {/* Profile Photo Upload & URL Control (Available on All Account Types) */}
                  <ProfilePhotoControl
                    displayName={profileDraftName || currentUser.displayName}
                    photoUrl={profileDraftPhotoUrl}
                    onChange={(newUrl) => {
                      setProfileDraftPhotoUrl(newUrl);
                      const err = validatePhotoUrl(newUrl);
                      setProfileErrors((prev) => ({ ...prev, photoUrl: err || '' }));
                      if (!err) {
                        handleUpdateActiveStudentProfile({ photoUrl: newUrl });
                        showToast(
                          newUrl
                            ? 'Updated profile photo'
                            : 'Removed profile photo'
                        );
                      }
                    }}
                    errorMessage={profileErrors.photoUrl}
                    label={`Profile Photo (${currentUser.role.toUpperCase()} ACCOUNT)`}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 border-t border-slate-200 pt-5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={100}
                        value={profileDraftName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setProfileDraftName(val);
                          setProfileErrors((prev) => ({
                            ...prev,
                            displayName: validateDisplayName(val) || '',
                          }));
                        }}
                        className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                          profileErrors.displayName
                            ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                            : 'border-slate-300 focus:border-blue-600'
                        }`}
                      />
                      {profileErrors.displayName && (
                        <p className="mt-1 text-xs font-medium text-red-600">
                          {profileErrors.displayName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Institution / College *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={150}
                        value={profileDraftCollege}
                        onChange={(e) => {
                          const val = e.target.value;
                          setProfileDraftCollege(val);
                          setProfileErrors((prev) => ({
                            ...prev,
                            college: validateCollegeName(val) || '',
                          }));
                        }}
                        className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                          profileErrors.college
                            ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                            : 'border-slate-300 focus:border-blue-600'
                        }`}
                      />
                      {profileErrors.college && (
                        <p className="mt-1 text-xs font-medium text-red-600">
                          {profileErrors.college}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Academic Branch *
                      </label>
                      <select
                        value={profileDraftBranch}
                        onChange={(e) => {
                          const val = e.target.value;
                          setProfileDraftBranch(val);
                          setProfileErrors((prev) => ({
                            ...prev,
                            branch: validateBranch(val) || '',
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
                      >
                        {ACADEMIC_BRANCHES.filter((b) => b !== 'All Branches').map((br) => (
                          <option key={br} value={br}>
                            {br}
                          </option>
                        ))}
                      </select>
                      {profileErrors.branch && (
                        <p className="mt-1 text-xs font-medium text-red-600">
                          {profileErrors.branch}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Study Year *
                        </label>
                        <select
                          value={profileDraftYear}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setProfileDraftYear(val);
                            setProfileErrors((prev) => ({
                              ...prev,
                              year: validateStudyYear(val) || '',
                            }));
                          }}
                          className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
                        >
                          {[1, 2, 3, 4, 5].map((yr) => (
                            <option key={yr} value={yr}>
                              Year {yr}
                            </option>
                          ))}
                        </select>
                        {profileErrors.year && (
                          <p className="mt-1 text-xs font-medium text-red-600">
                            {profileErrors.year}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Current CGPA *
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="10"
                          required
                          value={profileDraftCgpa}
                          onChange={(e) => {
                            const val = e.target.value;
                            setProfileDraftCgpa(val);
                            setProfileErrors((prev) => ({
                              ...prev,
                              cgpa: validateCgpa(val) || '',
                            }));
                          }}
                          className={`w-full rounded-lg border px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none ${
                            profileErrors.cgpa
                              ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                              : 'border-slate-300 focus:border-blue-600'
                          }`}
                        />
                        {profileErrors.cgpa && (
                          <p className="mt-1 text-xs font-medium text-red-600">
                            {profileErrors.cgpa}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-200 pt-4">
                    <div className="text-xs text-slate-500">
                      Signed in as <span className="font-mono font-semibold text-slate-800">{currentUser.email}</span> ({currentUser.role.toUpperCase()})
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Save Profile Details</span>
                    </button>
                  </div>
                </form>

                {/* Interests Selector */}
                <div className="border-t border-slate-200 pt-5 space-y-3">
                  <label className="block text-xs font-semibold text-slate-700">
                    Preferred Event Categories *
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {EVENT_CATEGORIES.map((cat) => {
                      const active = currentUser.interests.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => handleToggleInterest(cat)}
                          className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {active ? `✓ ${cat}` : cat}
                        </button>
                      );
                    })}
                  </div>
                  {interestError && (
                    <p className="text-xs font-medium text-red-600">{interestError}</p>
                  )}
                </div>

                {/* Technical & Creative Skills Manager */}
                <div className="border-t border-slate-200 pt-5 space-y-3">
                  <label className="block text-xs font-semibold text-slate-700">
                    Technical &amp; Creative Skills *
                  </label>

                  <form onSubmit={handleAddSkill} noValidate className="space-y-1.5">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        minLength={2}
                        maxLength={60}
                        value={newSkillInput}
                        onChange={(e) => {
                          setNewSkillInput(e.target.value);
                          if (skillError) setSkillError(null);
                        }}
                        placeholder="Add a skill (e.g., PyTorch, ROS2, TypeScript, Figma)..."
                        className={`flex-1 rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                          skillError
                            ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                            : 'border-slate-300 focus:border-blue-600'
                        }`}
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Add Skill</span>
                      </button>
                    </div>
                    {skillError && (
                      <p className="text-xs font-medium text-red-600">{skillError}</p>
                    )}
                  </form>

                  <div className="flex flex-wrap gap-2 pt-2">
                    {currentUser.skills.map((skill) => (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => handleRemoveSkill(skill)}
                        title="Click to remove skill"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded-md hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors whitespace-nowrap"
                      >
                        <span>{skill}</span>
                        <X className="h-3 w-3" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Festival Footer */}
      <footer className="border-t border-slate-200/90 bg-white px-6 py-10 mt-16">
        <div className="mx-auto max-w-7xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-6 pb-6 border-b border-slate-100">
            <div className="space-y-1">
              <div className="text-xl font-black text-slate-950 font-['Outfit'] flex items-center gap-2.5">
                <CareerraLogo size="md" />
                <span>Careerra</span>
              </div>
              <p className="text-xs text-slate-500 max-w-md">
                Annual Inter-College Cultural &amp; Tech Festival · Celebrating 3 days of hackathons, dance battles, robotics, and star nights across 45+ universities.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-slate-600 font-['Outfit']">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="hover:text-amber-600 transition-colors"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400 font-light">
            <div>
              © 2026 Careerra Festival Organizing Consortium. All rights reserved.
            </div>
            <div className="flex items-center gap-2 text-slate-500">
              <span>Powai, Mumbai</span>
              <span aria-hidden="true">·</span>
              <span>Central Amphitheater &amp; Innovation Arena</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-amber-600 font-medium">Nov 18–20, 2026</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Event Detail Modal */}
      <EventDetailModal
        event={selectedEvent}
        recommendation={
          selectedEvent ? recommendationByEventId.get(selectedEvent.eventId) : undefined
        }
        studentProfile={activeStudent}
        existingRegistration={
          selectedEvent
            ? registrations.find(
                (r) =>
                  r.userId === activeStudent.uid && r.eventId === selectedEvent.eventId
              )
            : undefined
        }
        isRegistering={isRegistering}
        onClose={() => setSelectedEvent(null)}
        onRegister={handleRegisterForEvent}
        onCancelRegistration={handleCancelRegistration}
        onFeedbackHelpful={(evt) => {
          recordInteraction(evt.eventId, 'feedback');
          showToast(`Logged positive recommendation feedback for "${evt.title}"`);
        }}
      />

      {/* Student Registration & QR Fee Payment Modal */}
      <EventRegistrationModal
        event={registrationModalEvent}
        student={activeStudent}
        isSubmitting={isRegistering}
        existingRegistration={
          registrationModalEvent
            ? registrations.find(
                (r) =>
                  r.userId === activeStudent.uid &&
                  r.eventId === registrationModalEvent.eventId
              )
            : undefined
        }
        onClose={() => setRegistrationModalEvent(null)}
        onConfirmRegistration={handleConfirmRegistrationWithPayment}
      />

      {/* User Login & Sign Up Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        initialMode={authModalMode}
        preferRole={authModalPreferRole}
        onClose={() => {
          setIsAuthModalOpen(false);
          setLinkedinPrefill(null);
          setLinkedinError(null);
        }}
        onAuthSuccess={handleAuthSuccess}
        onGoogleAuth={handleGoogleSignIn}
        linkedinPrefill={linkedinPrefill}
        linkedinError={linkedinError}
      />
    </div>
  );
}
