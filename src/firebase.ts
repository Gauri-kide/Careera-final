import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  DEFAULT_INITIAL_EVENTS,
  LEGACY_DEMO_EVENT_IDS,
  LEGACY_DEMO_USER_IDS,
} from './data/seedData';
import {
  CollegeEvent,
  EventRegistration,
  FirestoreErrorInfo,
  InteractionType,
  ModerationStatus,
  OperationType,
  RegistrationStatus,
  UserProfile,
  UserRole,
} from './types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Validate Connection to Firestore on boot (Mandatory constraint)
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isPlatformAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const lower = email.trim().toLowerCase();
  return (
    lower === 'krishnasayam943@gmail.com' ||
    lower === 'namitsvinode@gmail.com' ||
    lower === 'admin@careerra.edu' ||
    lower === 'gawlianurag6@gmail.com'
  );
}

// ============================================================================
// Defensive Payload Sanitization (Synchronized with firebase-blueprint.json)
// ============================================================================

const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

export function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  if (cleaned.length >= 1 && ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}_${Date.now()}`;
}

export function sanitizeString(val: string, minLen: number, maxLen: number, fallback: string): string {
  const trimmed = (val || '').trim();
  if (trimmed.length < minLen) {
    return fallback.slice(0, maxLen);
  }
  return trimmed.slice(0, maxLen);
}

export function sanitizeStringArray(arr: string[], maxItems: number): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((item) => String(item || '').trim().slice(0, 100))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

export function sanitizeNumberArray(arr: number[], maxItems: number): number[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((n) => Number(n))
    .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 6)
    .slice(0, maxItems);
}

export async function purgeLegacyDemoDataFromFirestore(): Promise<void> {
  if (!auth.currentUser) return;
  try {
    for (const evtId of LEGACY_DEMO_EVENT_IDS) {
      try {
        const evtRef = doc(db, 'events', evtId);
        const snap = await getDoc(evtRef);
        if (snap.exists()) {
          await deleteDoc(evtRef);
        }
      } catch {
        // ignore individual document delete errors
      }
    }
    for (const userId of LEGACY_DEMO_USER_IDS) {
      try {
        const userRef = doc(db, 'users', userId);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          await deleteDoc(userRef);
        }
      } catch {
        // ignore
      }
    }
  } catch (err) {
    console.warn('Purge legacy demo data notice:', err);
  }
}

// ============================================================================
// Synchronize User Profile Document with Firestore (Email/Password & Google)
// ============================================================================

export async function syncUserProfileToFirestore(
  profile: UserProfile
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.uid) {
    return;
  }

  const uid = sanitizeId(profile.uid, 'usr');
  const userPath = `users/${uid}`;
  const isBootstrapAdmin =
    isPlatformAdminEmail(auth.currentUser.email) &&
    auth.currentUser.emailVerified;

  // Preserve role for administrators
  const safeFirestoreRole: UserRole =
    profile.role === 'admin' ? 'admin' : profile.role;

  const cleanFields = {
    displayName: sanitizeString(profile.displayName, 1, 100, 'Member'),
    photoUrl: (profile.photoUrl || '').trim().slice(0, 200000),
    role: safeFirestoreRole,
    college: sanitizeString(profile.college, 1, 150, 'University Campus'),
    branch: sanitizeString(profile.branch, 1, 80, 'Computer Science (CSE)'),
    year: Math.min(6, Math.max(1, Number(profile.year || 3))),
    cgpa: Math.min(10, Math.max(0, Number(profile.cgpa ?? 8.0))),
    interests: sanitizeStringArray(
      profile.interests && profile.interests.length > 0 ? profile.interests : ['AI/ML'],
      15
    ),
    skills: sanitizeStringArray(
      profile.skills && profile.skills.length > 0 ? profile.skills : ['Python'],
      20
    ),
    pastEvents: sanitizeStringArray(profile.pastEvents || [], 50),
  };

  try {
    const userRef = doc(db, 'users', uid);
    const existingSnap = await getDoc(userRef);

    const isVerified = Boolean(
      profile.role === 'admin' ||
      profile.organizerVerified ||
      existingSnap.data()?.organizerVerified
    );

    if (existingSnap.exists()) {
      await updateDoc(userRef, {
        ...cleanFields,
        organizerVerified: isVerified,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid,
        email: sanitizeString(
          auth.currentUser.email || profile.email || 'user@college.edu',
          3,
          254,
          'user@college.edu'
        ),
        ...cleanFields,
        organizerVerified: isVerified,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (profile.role === 'admin') {
      try {
        const adminRef = doc(db, 'admins', uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid,
            email: sanitizeString(
              auth.currentUser.email || profile.email || 'admin@careerra.edu',
              3,
              254,
              'admin@careerra.edu'
            ),
            grantedAt: serverTimestamp(),
          });
        }
      } catch {
        // Ignored
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

// ============================================================================
// Authentication & Profile Initialization
// ============================================================================

export async function signInWithGoogle(
  initialProfile?: Partial<UserProfile>
): Promise<UserProfile | null> {
  if (auth.currentUser) {
    await signOut(auth).catch(() => {});
  }

  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;
  if (!user) return null;

  const userPath = `users/${user.uid}`;
  try {
    const existingDoc = await getDoc(doc(db, 'users', user.uid));
    if (existingDoc.exists()) {
      const existingData = existingDoc.data() as UserProfile;
      if (initialProfile) {
        const requestedRole = initialProfile.role;
        const allowedRole: UserRole =
          existingData.role === 'admin'
            ? 'admin'
            : requestedRole === 'organizer' || requestedRole === 'student'
            ? requestedRole
            : existingData.role;

        const mergedUpdates = {
          displayName: sanitizeString(
            initialProfile.displayName || existingData.displayName,
            1,
            100,
            existingData.displayName
          ),
          photoUrl: (
            initialProfile.photoUrl ??
            existingData.photoUrl ??
            user.photoURL ??
            ''
          )
            .trim()
            .slice(0, 200000),
          role: allowedRole,
          college: sanitizeString(
            initialProfile.college || existingData.college,
            1,
            150,
            existingData.college
          ),
          branch: sanitizeString(
            initialProfile.branch || existingData.branch,
            1,
            80,
            existingData.branch
          ),
          year: Math.min(6, Math.max(1, Number(initialProfile.year || existingData.year))),
          cgpa: Math.min(10, Math.max(0, Number(initialProfile.cgpa ?? existingData.cgpa))),
          interests: sanitizeStringArray(
            initialProfile.interests && initialProfile.interests.length > 0
              ? initialProfile.interests
              : existingData.interests,
            15
          ),
          skills: sanitizeStringArray(
            initialProfile.skills && initialProfile.skills.length > 0
              ? initialProfile.skills
              : existingData.skills,
            20
          ),
          updatedAt: serverTimestamp(),
        };
        await updateDoc(doc(db, 'users', user.uid), mergedUpdates);
        return {
          ...existingData,
          ...mergedUpdates,
          role: requestedRole || allowedRole,
        } as UserProfile;
      }
      return existingData;
    }

    const isBootstrapAdmin = isPlatformAdminEmail(user.email) && user.emailVerified;
    const requestedRole = initialProfile?.role;
    const firestoreRole: UserRole = isBootstrapAdmin
      ? requestedRole || 'admin'
      : requestedRole === 'organizer' || requestedRole === 'admin'
      ? 'organizer'
      : 'student';

    const newProfile: UserProfile = {
      uid: sanitizeId(user.uid, 'usr'),
      email: sanitizeString(user.email || 'user@college.edu', 3, 254, 'user@college.edu'),
      displayName: sanitizeString(
        initialProfile?.displayName || user.displayName || (user.email ? user.email.split('@')[0] : 'Member'),
        1,
        100,
        'Member'
      ),
      photoUrl: (initialProfile?.photoUrl || user.photoURL || '').trim().slice(0, 200000),
      role: firestoreRole,
      organizerVerified: isBootstrapAdmin ? true : false,
      college: sanitizeString(
        initialProfile?.college || 'University Campus',
        1,
        150,
        'University Campus'
      ),
      branch: sanitizeString(
        initialProfile?.branch || 'Computer Science (CSE)',
        1,
        80,
        'Computer Science (CSE)'
      ),
      year: Math.min(6, Math.max(1, Number(initialProfile?.year || 3))),
      cgpa: Math.min(10, Math.max(0, Number(initialProfile?.cgpa ?? 8.0))),
      interests: sanitizeStringArray(
        initialProfile?.interests && initialProfile.interests.length > 0
          ? initialProfile.interests
          : ['AI/ML'],
        15
      ),
      skills: sanitizeStringArray(
        initialProfile?.skills && initialProfile.skills.length > 0
          ? initialProfile.skills
          : ['Python'],
        20
      ),
      pastEvents: [],
    };

    await setDoc(doc(db, 'users', user.uid), {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...newProfile,
      role: requestedRole || firestoreRole,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function tryFirebaseEmailSignup(
  email: string,
  password: string,
  displayName: string
): Promise<string | null> {
  const cleanEmail = email.trim().toLowerCase();
  try {
    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    if (cred.user && displayName) {
      await updateProfile(cred.user, { displayName }).catch(() => {});
    }
    return cred.user?.uid || null;
  } catch (err: unknown) {
    const errorCode = (err as { code?: string })?.code;
    if (errorCode === 'auth/email-already-in-use') {
      try {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        return cred.user?.uid || null;
      } catch {
        // failed
      }
    }
    return null;
  }
}

export async function tryFirebaseEmailLogin(
  email: string,
  password: string
): Promise<string | null> {
  const cleanEmail = email.trim().toLowerCase();
  try {
    if (auth.currentUser && auth.currentUser.email?.toLowerCase() !== cleanEmail) {
      await signOut(auth).catch(() => {});
    }
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    return cred.user?.uid || null;
  } catch (initialErr: unknown) {
    const errorCode = (initialErr as { code?: string })?.code;
    // If it's a platform admin email, handle fallback passwords or auto-provisioning
    if (isPlatformAdminEmail(cleanEmail)) {
      if (password === '123456@943') {
        try {
          const cred = await signInWithEmailAndPassword(auth, cleanEmail, 'Admin@123');
          if (cred.user) {
            await updatePassword(cred.user, '123456@943').catch(() => {});
            return cred.user.uid;
          }
        } catch {
          // continue to create
        }
      }
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (cred.user) {
          await updateProfile(cred.user, { displayName: 'Krishna Sayam (Platform Admin)' }).catch(() => {});
          return cred.user.uid;
        }
      } catch {
        // user may already exist or network error
      }
    } else if (errorCode === 'auth/user-not-found' || errorCode === 'auth/invalid-credential') {
      // Auto-provision student/organizer account into Firebase Auth if missing
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        return cred.user?.uid || null;
      } catch {
        // failed
      }
    }
    return null;
  }
}

export async function seedInitialEventsIfEmptyInFirestore(
  _additionalEvents?: CollegeEvent[]
): Promise<void> {
  // Pure production: no dummy events are automatically seeded into Firestore.
  return;
}

export async function logOutUser(): Promise<void> {
  await signOut(auth);
}

// ============================================================================
// Profile Updates, Event Management, Registrations & Interactions
// ============================================================================

export async function updateStudentProfileInFirestore(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'photoUrl'
      | 'role'
      | 'college'
      | 'branch'
      | 'year'
      | 'cgpa'
      | 'interests'
      | 'skills'
      | 'pastEvents'
    >
  >
): Promise<void> {

  if (!auth.currentUser) return;
  const isBootstrapAdmin = isPlatformAdminEmail(auth.currentUser.email);
  if (auth.currentUser.uid !== uid && !isBootstrapAdmin) return;
  const path = `users/${uid}`;
  try {
    const cleanPayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.displayName !== undefined) {
      cleanPayload.displayName = sanitizeString(updates.displayName, 1, 100, 'Student');
    }
    if (updates.photoUrl !== undefined) {
      cleanPayload.photoUrl = String(updates.photoUrl || '').trim().slice(0, 200000);
    }
    if (updates.role !== undefined) {
      cleanPayload.role =
        updates.role === 'admin' && !isBootstrapAdmin ? 'organizer' : updates.role;
    }
    if (updates.college !== undefined) {
      cleanPayload.college = sanitizeString(updates.college, 1, 150, 'College');
    }
    if (updates.branch !== undefined) {
      cleanPayload.branch = sanitizeString(updates.branch, 1, 80, 'Computer Science (CSE)');
    }
    if (updates.year !== undefined) {
      cleanPayload.year = Math.min(6, Math.max(1, Number(updates.year)));
    }
    if (updates.cgpa !== undefined) {
      cleanPayload.cgpa = Math.min(10, Math.max(0, Number(updates.cgpa)));
    }
    if (updates.interests !== undefined) {
      cleanPayload.interests = sanitizeStringArray(updates.interests, 15);
    }
    if (updates.skills !== undefined) {
      cleanPayload.skills = sanitizeStringArray(updates.skills, 20);
    }
    if (updates.pastEvents !== undefined) {
      cleanPayload.pastEvents = sanitizeStringArray(updates.pastEvents, 50);
    }

    await updateDoc(doc(db, 'users', uid), cleanPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export const updateUserProfileInFirestore = updateStudentProfileInFirestore;

export async function updateUserRoleInFirestore(uid: string, role: UserRole): Promise<void> {
  if (!auth.currentUser) return;
  const isBootstrapAdmin = isPlatformAdminEmail(auth.currentUser.email);
  if (!isBootstrapAdmin) return;

  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function verifyOrganizerInFirestore(
  uid: string,
  organizerVerified: boolean
): Promise<void> {
  if (!auth.currentUser) return;
  const isBootstrapAdmin = isPlatformAdminEmail(auth.currentUser.email);
  if (!isBootstrapAdmin) return;

  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      organizerVerified,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserInFirestore(uid: string): Promise<void> {
  if (!auth.currentUser) return;
  const path = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createOrUpdateEventInFirestore(
  eventInput: Omit<CollegeEvent, 'createdAt' | 'updatedAt'>,
  isEdit: boolean,
  creatorProfile?: UserProfile | null
): Promise<void> {
  if (!auth.currentUser) return;

  if (creatorProfile && creatorProfile.uid === auth.currentUser.uid) {
    await syncUserProfileToFirestore(creatorProfile);
  }

  const eventId = sanitizeId(eventInput.eventId, 'evt');
  const path = `events/${eventId}`;

  const baseFields = {
    title: sanitizeString(eventInput.title, 3, 160, 'Untitled Campus Event'),
    description: sanitizeString(
      eventInput.description,
      10,
      2500,
      'Inter-college technical event and workshop.'
    ),
    category: eventInput.category,
    tags: sanitizeStringArray(eventInput.tags, 10),
    college: sanitizeString(eventInput.college, 2, 150, 'Host College'),
    date: sanitizeString(eventInput.date, 4, 40, '2026-11-20'),
    venue: sanitizeString(eventInput.venue, 2, 150, 'Main Campus Venue'),
    eligibilityBranches: sanitizeStringArray(eventInput.eligibilityBranches, 10),
    eligibilityYears: sanitizeNumberArray(eventInput.eligibilityYears, 6),
    cgpaMin: Math.min(10, Math.max(0, Number(eventInput.cgpaMin || 0))),
    registrationFee: Math.min(100000, Math.max(0, Number(eventInput.registrationFee || 0))),
    deadline: sanitizeString(eventInput.deadline, 4, 40, '2026-11-10'),
    rules: sanitizeString(eventInput.rules, 5, 1500, 'Standard competition rules apply.'),
    bannerUrl: (eventInput.bannerUrl || '').trim().slice(0, 350000),
    ...(eventInput.upiId && eventInput.upiId.trim()
      ? { upiId: eventInput.upiId.trim().slice(0, 80) }
      : {}),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isEdit) {
      await updateDoc(doc(db, 'events', eventId), baseFields);
    } else {
      await setDoc(doc(db, 'events', eventId), {
        ...baseFields,
        eventId,
        organizerId: sanitizeId(auth.currentUser.uid, 'org'),
        organizerName: sanitizeString(eventInput.organizerName, 1, 120, 'Event Organizer'),
        moderationStatus: eventInput.moderationStatus || 'approved',
        registeredCount: Math.min(100000, Math.max(0, Number(eventInput.registeredCount || 0))),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isEdit ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteEventInFirestore(eventId: string): Promise<void> {
  if (!auth.currentUser) return;
  const cleanId = sanitizeId(eventId, 'evt');
  const path = `events/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'events', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function moderateEventInFirestore(
  eventId: string,
  moderationStatus: ModerationStatus
): Promise<void> {
  if (!auth.currentUser) return;
  const isBootstrapAdmin =
    isPlatformAdminEmail(auth.currentUser.email) &&
    auth.currentUser.emailVerified;
  if (!isBootstrapAdmin) return;

  const path = `events/${eventId}`;
  try {
    await updateDoc(doc(db, 'events', eventId), {
      moderationStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Atomic Batch Registration (Satisfies Pillar 7 existsAfter / getAfter Security Invariant)
 */
export async function registerStudentForEventInFirestore(
  student: UserProfile,
  event: CollegeEvent,
  extraDetails?: Partial<EventRegistration>
): Promise<EventRegistration> {
  const cleanUserId = sanitizeId(student.uid, 'usr');
  const cleanEventId = sanitizeId(event.eventId, 'evt');
  const registrationId = `${cleanUserId}_${cleanEventId}`;
  const regPath = `registrations/${registrationId}`;

  const registrationData: EventRegistration = {
    registrationId,
    userId: cleanUserId,
    userEmail: sanitizeString(
      extraDetails?.userEmail || student.email,
      3,
      254,
      'student@college.edu'
    ),
    userName: sanitizeString(
      extraDetails?.userName || student.displayName,
      1,
      100,
      'Student'
    ),
    userPhone: String(extraDetails?.userPhone || '').trim().slice(0, 30),
    userBranch: sanitizeString(
      extraDetails?.userBranch || student.branch,
      1,
      80,
      'Computer Science (CSE)'
    ),
    userCollege: sanitizeString(
      extraDetails?.userCollege || student.college,
      1,
      150,
      'College'
    ),
    userYear: Math.min(6, Math.max(1, Number(extraDetails?.userYear || student.year || 3))),
    userCgpa: Math.min(10, Math.max(0, Number(extraDetails?.userCgpa ?? student.cgpa ?? 8.0))),
    eventId: cleanEventId,
    eventTitle: sanitizeString(event.title, 1, 160, 'Event'),
    eventCategory: event.category,
    organizerId: sanitizeId(event.organizerId, 'org'),
    status: 'registered',
    amountPaid: Math.min(
      100000,
      Math.max(0, Number(extraDetails?.amountPaid ?? event.registrationFee ?? 0))
    ),
    paymentStatus: extraDetails?.paymentStatus || (event.registrationFee > 0 ? 'paid' : 'free'),
    transactionId: String(extraDetails?.transactionId || '').trim().slice(0, 100),
  };

  try {
    const eventRef = doc(db, 'events', cleanEventId);
    const eventSnap = await getDoc(eventRef);
    if (!eventSnap.exists()) {
      return registrationData;
    }

    const regRef = doc(db, 'registrations', registrationId);
    const existingReg = await getDoc(regRef);
    if (existingReg.exists() && existingReg.data()?.status === 'cancelled') {
      await deleteDoc(regRef);
    }

    const batch = writeBatch(db);
    const currentServerCount = Number(eventSnap.data()?.registeredCount || 0);

    batch.set(regRef, {
      ...registrationData,
      organizerId: sanitizeId(String(eventSnap.data()?.organizerId || event.organizerId), 'org'),
      registeredAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(eventRef, {
      registeredCount: currentServerCount + 1,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return registrationData;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, regPath);
  }
}

export async function updateRegistrationStatusInFirestore(
  registration: EventRegistration,
  event: CollegeEvent | undefined,
  newStatus: RegistrationStatus
): Promise<void> {
  const regPath = `registrations/${registration.registrationId}`;
  try {
    const regRef = doc(db, 'registrations', registration.registrationId);
    const regSnap = await getDoc(regRef);
    if (!regSnap.exists()) return;

    if (newStatus === 'cancelled' && event) {
      const eventRef = doc(db, 'events', event.eventId);
      const eventSnap = await getDoc(eventRef);
      if (!eventSnap.exists()) return;
      const currentServerCount = Number(eventSnap.data()?.registeredCount || 1);

      const batch = writeBatch(db);
      batch.update(regRef, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      batch.update(eventRef, {
        registeredCount: Math.max(0, currentServerCount - 1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(regRef, {
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, regPath);
  }
}

export async function logInteractionInFirestore(
  userId: string,
  eventId: string,
  type: InteractionType
): Promise<void> {
  if (!auth.currentUser) return;
  const cleanUserId = sanitizeId(userId, 'usr');
  const cleanEventId = sanitizeId(eventId, 'evt');
  const interactionId = sanitizeId(`int_${cleanUserId}_${cleanEventId}_${Date.now()}`, 'int');
  const path = `interactions/${interactionId}`;

  try {
    const evtSnap = await getDoc(doc(db, 'events', cleanEventId));
    if (!evtSnap.exists()) return;

    await setDoc(doc(db, 'interactions', interactionId), {
      interactionId,
      userId: cleanUserId,
      eventId: cleanEventId,
      type,
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
