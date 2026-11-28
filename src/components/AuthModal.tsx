import React, { useState } from 'react';
import {
  X,
  LogIn,
  UserPlus,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import { CareerraLogo } from './CareerraLogo';
import {
  ACADEMIC_BRANCHES,
  EVENT_CATEGORIES,
} from '../data/seedData';
import {
  syncUserProfileToFirestore,
  tryFirebaseEmailLogin,
  tryFirebaseEmailSignup,
} from '../firebase';
import {
  validateBranch,
  validateCgpa,
  validateCollegeName,
  validateDisplayName,
  validateEmail,
  validateInterests,
  validatePassword,
  validatePhotoUrl,
  validateSkillsList,
  validateStudyYear,
} from '../lib/validation';
import { EventCategory, UserProfile } from '../types';
import { ProfilePhotoControl } from './ProfilePhotoControl';
import { PRIMARY_ADMIN_CREDENTIAL } from '../data/authConfig';
import {
  LinkedInPrefill,
  LinkedInConfigStatus,
  getLinkedInConfigStatus,
  isLinkedInEnabled,
  startLinkedInLogin,
} from '../lib/linkedinClient';

export type AuthModalMode = 'login' | 'signup' | 'admin-signup';
type SignupAccountRole = 'student' | 'organizer';

interface AuthModalProps {
  isOpen: boolean;
  initialMode: AuthModalMode;
  preferRole?: 'student' | 'organizer' | 'admin';
  onClose: () => void;
  onAuthSuccess: (profile: UserProfile, isNewSignup: boolean) => void;
  onGoogleAuth: (customSignupProfile?: Partial<UserProfile>) => Promise<void>;
  /** Set after "Continue with LinkedIn": name, email and photo come from LinkedIn (editable form). */
  linkedinPrefill?: LinkedInPrefill | null;
  /** Message to show when the LinkedIn round-trip failed. */
  linkedinError?: string | null;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialMode,
  preferRole,
  onClose,
  onAuthSuccess,
  onGoogleAuth,
  linkedinPrefill = null,
  linkedinError = null,
}) => {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [linkedInStatus, setLinkedInStatus] = useState<LinkedInConfigStatus | null>(null);
  const modalContainerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (isOpen) {
      getLinkedInConfigStatus().then(setLinkedInStatus);
    }
  }, [isOpen]);

  React.useEffect(() => {
    if (errorMsg && modalContainerRef.current) {
      modalContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [errorMsg]);

  // Login Form State & Field Validation Errors
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginErrors, setLoginErrors] = useState<Record<string, string>>({});

  // Sign Up Form State — Strictly Student Account or College Organizer
  const [signupRole, setSignupRole] = useState<SignupAccountRole>('student');
  const [signupPhotoUrl, setSignupPhotoUrl] = useState('');
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupCollege, setSignupCollege] = useState('');
  const [signupBranch, setSignupBranch] = useState('Computer Science (CSE)');
  const [signupYear, setSignupYear] = useState<number>(3);
  const [signupCgpa, setSignupCgpa] = useState<string>('8.5');
  const [signupInterests, setSignupInterests] = useState<EventCategory[]>([
    'AI/ML',
    'Web Dev',
  ]);
  const [signupSkillsInput, setSignupSkillsInput] = useState(
    'Python, React, TypeScript'
  );
  const [signupErrors, setSignupErrors] = useState<Record<string, string>>({});

  // Admin Profile Creation Form State (Activated via admin@careerra.edu / Admin@123)
  const [adminName, setAdminName] = useState('Platform Administrator');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [adminCollege, setAdminCollege] = useState('Careerra Platform Governance Board');
  const [adminBranch, setAdminBranch] = useState('Platform Operations & Governance');
  const [adminErrors, setAdminErrors] = useState<Record<string, string>>({});
  const [adminSuccessNotice, setAdminSuccessNotice] = useState<string | null>(null);

  React.useEffect(() => {
    setMode(initialMode);
    setErrorMsg(null);
    setLoginErrors({});
    setSignupErrors({});
    setAdminErrors({});
    setLoginEmail('');
    setLoginPassword('');
  }, [initialMode, isOpen, preferRole]);

  // Coming back from LinkedIn: fill the sign-up form with what LinkedIn shared. Everything stays editable
  // except the verified email. Skills / interests are NOT shared by LinkedIn, so the user chooses them.
  React.useEffect(() => {
    if (!isOpen) return;
    if (linkedinPrefill) {
      const h = linkedinPrefill.hints;
      setMode('signup');
      setSignupRole(linkedinPrefill.role);
      setSignupName(linkedinPrefill.name);
      setSignupEmail(linkedinPrefill.email);
      setSignupPhotoUrl(linkedinPrefill.photoUrl);
      setSignupCollege(h.college || '');
      if (h.branch) setSignupBranch(h.branch);
      if (h.year) setSignupYear(h.year);
      if (h.cgpa !== undefined) setSignupCgpa(String(h.cgpa));
      setSignupInterests((h.interests as EventCategory[] | undefined) || []);
      setSignupSkillsInput((h.skills || []).join(', '));
      setSignupErrors({});
      setErrorMsg(null);
    } else if (linkedinError) {
      setMode('login');
      setErrorMsg(linkedinError);
    }
  }, [linkedinPrefill, linkedinError, isOpen]);

  const isLinkedInSignup = Boolean(linkedinPrefill);

  if (!isOpen) return null;

  const parseSkills = (raw: string): string[] =>
    raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
      .slice(0, 20);

  const toggleSignupInterest = (cat: EventCategory) => {
    setSignupInterests((prev) => {
      const next = prev.includes(cat)
        ? prev.filter((c) => c !== cat)
        : [...prev, cat];
      const err = validateInterests(next);
      setSignupErrors((e) => ({ ...e, interests: err || '' }));
      return next;
    });
  };

  // Validate all Login fields
  const runLoginValidation = (): boolean => {
    const errs: Record<string, string> = {};
    const emailErr = validateEmail(loginEmail);
    if (emailErr) errs.email = emailErr;

    const passErr = validatePassword(loginPassword, false);
    if (passErr) errs.password = passErr;

    setLoginErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // Validate all Sign Up fields
  const runSignupValidation = (): boolean => {
    const errs: Record<string, string> = {};

    if (signupRole !== 'student' && signupRole !== 'organizer') {
      errs.role = 'Account type must be Student Account or College Organizer.';
    }

    const photoErr = validatePhotoUrl(signupPhotoUrl);
    if (photoErr) errs.photoUrl = photoErr;

    const nameErr = validateDisplayName(signupName);
    if (nameErr) errs.displayName = nameErr;

    if (!isLinkedInSignup) {
      const emailErr = validateEmail(signupEmail);
      if (emailErr) errs.email = emailErr;

      const passErr = validatePassword(signupPassword, true);
      if (passErr) errs.password = passErr;
    }

    const collegeErr = validateCollegeName(signupCollege);
    if (collegeErr) errs.college = collegeErr;

    const branchErr = validateBranch(signupBranch);
    if (branchErr) errs.branch = branchErr;

    const yearErr = validateStudyYear(signupYear);
    if (yearErr) errs.year = yearErr;

    const cgpaErr = validateCgpa(signupCgpa);
    if (cgpaErr) errs.cgpa = cgpaErr;

    const interestsErr = validateInterests(signupInterests);
    if (interestsErr) errs.interests = interestsErr;

    const parsedSkills = parseSkills(signupSkillsInput);
    const skillsErr = validateSkillsList(parsedSkills);
    if (skillsErr) errs.skills = skillsErr;

    setSignupErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!runLoginValidation()) {
      return;
    }

    const cleanEmail = loginEmail.trim().toLowerCase();
    const cleanPassword = loginPassword.trim();

    // Intercept Master Bootstrap Admin credentials
    if (cleanEmail === 'admin@careerra.edu' && (cleanPassword === 'Admin@123' || loginPassword === 'Admin@123')) {
      setMode('admin-signup');
      setAdminSuccessNotice(null);
      setErrorMsg(null);
      setLoginPassword('');
      return;
    }

    setIsSubmitting(true);
    try {
      const firebaseUid = await tryFirebaseEmailLogin(cleanEmail, loginPassword);

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password: loginPassword,
        }),
      });

      const data = (await res.json()) as {
        user?: UserProfile;
        error?: string;
        requiresAdminProfileSetup?: boolean;
      };

      if (data.requiresAdminProfileSetup) {
        setIsSubmitting(false);
        setMode('admin-signup');
        setAdminSuccessNotice(null);
        setErrorMsg(null);
        setLoginPassword('');
        return;
      }

      if (!res.ok || !data.user) {
        setErrorMsg(data.error || 'Invalid email or password.');
        return;
      }

      const finalUser: UserProfile = firebaseUid
        ? { ...data.user, uid: firebaseUid }
        : data.user;

      if (firebaseUid) {
        await syncUserProfileToFirestore(finalUser).catch(() => {});
      }

      onAuthSuccess(finalUser, false);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to log in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdminSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const errs: Record<string, string> = {};
    const cleanAdminName = adminName.trim();
    if (cleanAdminName.length < 2) {
      errs.name = 'Please enter administrator full name (at least 2 characters).';
    }

    const cleanAdminEmail = adminEmail.trim().toLowerCase();
    const emailErr = validateEmail(cleanAdminEmail);
    if (emailErr) {
      errs.email = emailErr;
    }

    const passErr = validatePassword(adminPassword, true);
    if (passErr) {
      errs.password = passErr;
    }

    if (adminPassword !== adminConfirmPassword) {
      errs.confirmPassword = 'Passwords do not match.';
    }

    setAdminErrors(errs);
    if (Object.keys(errs).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const firebaseUid = await tryFirebaseEmailSignup(
        cleanAdminEmail,
        adminPassword,
        cleanAdminName
      );

      const payload = {
        uid: firebaseUid || undefined,
        displayName: cleanAdminName,
        email: cleanAdminEmail,
        password: adminPassword,
        role: 'admin' as const,
        masterAdminKey: 'Admin@123',
        college: adminCollege.trim() || 'Careerra Platform Governance Board',
        branch: adminBranch.trim() || 'Platform Operations & Governance',
        year: 4,
        cgpa: 9.8,
        interests: ['AI/ML', 'Web Dev', 'Cyber Security', 'Robotics', 'Design', 'Cultural'] as EventCategory[],
        skills: ['Platform Governance', 'Event Moderation', 'Security Auditing', 'Full-Stack'],
      };

      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as { user?: UserProfile; error?: string; updated?: boolean };
      if (!res.ok || !data.user) {
        setErrorMsg(data.error || 'Failed to create administrator profile.');
        setIsSubmitting(false);
        return;
      }

      if (firebaseUid) {
        await syncUserProfileToFirestore(data.user).catch(() => {});
      }

      // Success: Switch to login window where admin will enter registered email and password to login as admin
      setAdminSuccessNotice(
        `Administrator profile created successfully for ${cleanAdminEmail}! Enter your registered password to log in as Administrator.`
      );
      setLoginEmail(cleanAdminEmail);
      setLoginPassword('');
      setAdminPassword('');
      setAdminConfirmPassword('');
      setMode('login');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create administrator profile.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!runSignupValidation()) {
      return;
    }

    if (linkedinPrefill) {
      setIsSubmitting(true);
      try {
        const res = await fetch('/api/auth/linkedin/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            signupToken: linkedinPrefill.signupToken,
            displayName: signupName.trim(),
            photoUrl: signupPhotoUrl.trim(),
            role: signupRole,
            college: signupCollege.trim(),
            branch: signupBranch,
            year: signupYear,
            cgpa: Number(parseFloat(signupCgpa).toFixed(2)),
            interests: signupInterests,
            skills: parseSkills(signupSkillsInput),
          }),
        });
        const data = (await res.json()) as { user?: UserProfile; error?: string };
        if (!res.ok || !data.user) {
          setErrorMsg(data.error || 'Failed to create account.');
          return;
        }
        onAuthSuccess(data.user, true);
        onClose();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to create account.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanEmail = signupEmail.trim().toLowerCase();
      const cleanName = signupName.trim();
      const firebaseUid = await tryFirebaseEmailSignup(
        cleanEmail,
        signupPassword,
        cleanName
      );

      const parsedSkills = parseSkills(signupSkillsInput);

      const payload: Partial<UserProfile> & { password?: string } = {
        uid: firebaseUid || undefined,
        displayName: cleanName,
        photoUrl: signupPhotoUrl.trim(),
        email: cleanEmail,
        password: signupPassword,
        role: signupRole,
        college: signupCollege.trim(),
        branch: signupBranch,
        year: signupYear,
        cgpa: Number(parseFloat(signupCgpa).toFixed(2)),
        interests: signupInterests,
        skills: parsedSkills,
      };

      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as { user?: UserProfile; error?: string };
      if (!res.ok || !data.user) {
        setErrorMsg(data.error || 'Failed to create account.');
        return;
      }

      if (firebaseUid) {
        await syncUserProfileToFirestore(data.user).catch(() => {});
      }

      onAuthSuccess(data.user, true);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLinkedInClick = async () => {
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const hints: Partial<UserProfile> = {};
      if (mode === 'signup') {
        if (signupName.trim()) hints.displayName = signupName.trim();
        if (signupEmail.trim()) hints.email = signupEmail.trim();
        if (signupCollege.trim()) hints.college = signupCollege.trim();
        hints.branch = signupBranch;
        hints.year = signupYear;
        const cg = parseFloat(signupCgpa);
        if (!Number.isNaN(cg)) hints.cgpa = Math.min(10, Math.max(0, cg));
        if (signupInterests.length) hints.interests = signupInterests;
        const sk = parseSkills(signupSkillsInput);
        if (sk.length) hints.skills = sk;
      }
      startLinkedInLogin(
        mode === 'signup' ? signupRole : 'student',
        hints,
        mode === 'signup' ? 'signup' : 'login'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to connect to LinkedIn.');
      modalContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const LinkedInButton = ({ label }: { label: string }) => (
    <div className="space-y-1.5">
      <button
        type="button"
        disabled={isSubmitting}
        onClick={handleLinkedInClick}
        className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0A66C2] rounded-lg hover:bg-[#004182] transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer shadow-xs"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
          <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
        </svg>
        <span>{label}</span>
      </button>
    </div>
  );

  const handleGoogleClick = async () => {
    setErrorMsg(null);

    if (mode === 'signup') {
      // Validate academic/profile fields if provided before Google Sign-Up
      const errs: Record<string, string> = {};
      if (signupCollege.trim() && validateCollegeName(signupCollege)) {
        errs.college = validateCollegeName(signupCollege)!;
      }
      if (validateBranch(signupBranch)) {
        errs.branch = validateBranch(signupBranch)!;
      }
      if (validateStudyYear(signupYear)) {
        errs.year = validateStudyYear(signupYear)!;
      }
      if (validateCgpa(signupCgpa)) {
        errs.cgpa = validateCgpa(signupCgpa)!;
      }
      if (validateInterests(signupInterests)) {
        errs.interests = validateInterests(signupInterests)!;
      }
      const parsedSkills = parseSkills(signupSkillsInput);
      if (validateSkillsList(parsedSkills)) {
        errs.skills = validateSkillsList(parsedSkills)!;
      }
      if (Object.keys(errs).length > 0) {
        setSignupErrors(errs);
        return;
      }
    }

    setIsSubmitting(true);
    try {
      if (mode === 'signup') {
        const parsedSkills = parseSkills(signupSkillsInput);

        await onGoogleAuth({
          displayName: signupName.trim() || undefined,
          photoUrl: signupPhotoUrl.trim() || undefined,
          role: signupRole,
          college: signupCollege.trim() || 'University Campus',
          branch: signupBranch,
          year: signupYear,
          cgpa: Math.min(10, Math.max(0, parseFloat(signupCgpa) || 8.0)),
          interests: signupInterests.length > 0 ? signupInterests : ['AI/ML'],
          skills: parsedSkills.length > 0 ? parsedSkills : ['Python'],
        });
      } else {
        await onGoogleAuth();
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google authentication failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div ref={modalContainerRef} className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Top Modal Header + Segmented Mode Switcher */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <CareerraLogo size="sm" />
            <span
              id="auth-modal-title"
              className="text-xl font-black tracking-tight text-slate-900 font-['Outfit']"
            >
              {mode === 'login'
                ? 'Log In to Careerra'
                : mode === 'admin-signup'
                ? 'Create Platform Administrator Profile'
                : 'Register for Careerra Festival'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {mode === 'admin-signup' ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-amber-900 bg-amber-100 border border-amber-300 rounded-lg">
                <ShieldCheck className="h-3.5 w-3.5 text-amber-700" />
                <span>Admin Profile Setup</span>
              </span>
            ) : (
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Log In</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'signup'
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Sign Up</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close authentication modal"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* =================================================================
              MODE 1: LOG IN
             ================================================================= */}
          {mode === 'login' && (
            <div className="space-y-6">
              {adminSuccessNotice && (
                <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 flex items-start gap-3">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-emerald-950 uppercase tracking-wide">
                      Administrator Profile Created
                    </div>
                    <p className="text-xs text-emerald-800 leading-relaxed">
                      {adminSuccessNotice}
                    </p>
                  </div>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLoginEmail(val);
                      if (loginErrors.email) {
                        setLoginErrors((prev) => ({
                          ...prev,
                          email: validateEmail(val) || '',
                        }));
                      }
                    }}
                    onBlur={() =>
                      setLoginErrors((prev) => ({
                        ...prev,
                        email: validateEmail(loginEmail) || '',
                      }))
                    }
                    placeholder="you@college.edu"
                    className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                      loginErrors.email
                        ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                        : 'border-slate-300 focus:border-blue-600'
                    }`}
                  />
                  {loginErrors.email && (
                    <p className="mt-1 text-xs font-medium text-red-600">
                      {loginErrors.email}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Password *
                  </label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLoginPassword(val);
                      if (loginErrors.password) {
                        setLoginErrors((prev) => ({
                          ...prev,
                          password: validatePassword(val, false) || '',
                        }));
                      }
                    }}
                    onBlur={() =>
                      setLoginErrors((prev) => ({
                        ...prev,
                        password: validatePassword(loginPassword, false) || '',
                      }))
                    }
                    placeholder="Enter your password (min 6 characters)"
                    className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                      loginErrors.password
                        ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                        : 'border-slate-300 focus:border-blue-600'
                    }`}
                  />
                  {loginErrors.password && (
                    <p className="mt-1 text-xs font-medium text-red-600">
                      {loginErrors.password}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 rounded-xl transition-all shadow-xs whitespace-nowrap disabled:opacity-50 font-['Outfit']"
                  >
                    <span>{isSubmitting ? 'Signing In...' : 'Log In with Email'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <LinkedInButton label="Continue with LinkedIn" />
              </form>

              <div className="border-t border-slate-200 pt-4 flex items-center justify-between text-xs text-slate-600">
                <span>Don&apos;t have an account yet?</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg(null);
                  }}
                  className="font-semibold text-blue-600 hover:text-blue-800"
                >
                  Create a Student or Organizer Account →
                </button>
              </div>
            </div>
          )}

          {/* =================================================================
              MODE 2: SIGN UP / CREATE ACCOUNT
              Strictly Student Account and College Organizer
             ================================================================= */}
          {mode === 'signup' && (
            <form onSubmit={handleSignupSubmit} noValidate className="space-y-5">
              {isLinkedInSignup && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
                  <span className="font-semibold">Signed in with LinkedIn.</span> We filled in your name, email
                  and photo from LinkedIn. Please check them, then add your college details, interests and
                  skills (LinkedIn does not share these). You can edit everything except your verified email.
                </div>
              )}
              {/* Role Selection: Strictly Student Account & College Organizer */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Account Type *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(
                    [
                      {
                        id: 'student',
                        title: 'Student Account',
                        desc: 'Discover profile-matched events & register',
                      },
                      {
                        id: 'organizer',
                        title: 'College Organizer',
                        desc: 'Publish events, view analytics & export CSV',
                      },
                    ] as { id: SignupAccountRole; title: string; desc: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSignupRole(item.id);
                        setSignupErrors((prev) => ({ ...prev, role: '' }));
                      }}
                      className={`text-left p-3.5 rounded-lg border transition-colors ${
                        signupRole === item.id
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold">{item.title}</div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          signupRole === item.id ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {item.desc}
                      </div>
                    </button>
                  ))}
                </div>
                {signupErrors.role && (
                  <p className="mt-1 text-xs font-medium text-red-600">
                    {signupErrors.role}
                  </p>
                )}
              </div>

              {/* Profile Photo Upload & URL Control */}
              <ProfilePhotoControl
                displayName={signupName || 'New User'}
                photoUrl={signupPhotoUrl}
                onChange={(url) => {
                  setSignupPhotoUrl(url);
                  setSignupErrors((prev) => ({
                    ...prev,
                    photoUrl: validatePhotoUrl(url) || '',
                  }));
                }}
                errorMessage={signupErrors.photoUrl}
                label="Profile Photo (Student & Organizer Accounts)"
              />

              {/* Core Identity & Credentials */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={signupName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSignupName(val);
                      if (signupErrors.displayName) {
                        setSignupErrors((prev) => ({
                          ...prev,
                          displayName: validateDisplayName(val) || '',
                        }));
                      }
                    }}
                    onBlur={() =>
                      setSignupErrors((prev) => ({
                        ...prev,
                        displayName: validateDisplayName(signupName) || '',
                      }))
                    }
                    placeholder="Enter your full name"
                    className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                      signupErrors.displayName
                        ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                        : 'border-slate-300 focus:border-blue-600'
                    }`}
                  />
                  {signupErrors.displayName && (
                    <p className="mt-1 text-xs font-medium text-red-600">
                      {signupErrors.displayName}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    readOnly={isLinkedInSignup}
                    title={isLinkedInSignup ? 'Verified by LinkedIn' : undefined}
                    value={signupEmail}
                    onChange={(e) => {
                      if (isLinkedInSignup) return;
                      const val = e.target.value;
                      setSignupEmail(val);
                      if (signupErrors.email) {
                        setSignupErrors((prev) => ({
                          ...prev,
                          email: validateEmail(val) || '',
                        }));
                      }
                    }}
                    onBlur={() =>
                      setSignupErrors((prev) => ({
                        ...prev,
                        email: validateEmail(signupEmail) || '',
                      }))
                    }
                    placeholder="you@college.edu"
                    className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                      isLinkedInSignup ? 'bg-slate-100 cursor-not-allowed ' : ''
                    }${
                      signupErrors.email
                        ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                        : 'border-slate-300 focus:border-blue-600'
                    }`}
                  />
                  {signupErrors.email && (
                    <p className="mt-1 text-xs font-medium text-red-600">
                      {signupErrors.email}
                    </p>
                  )}
                </div>

                {!isLinkedInSignup && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Password (min 6 chars, letter + number) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={signupPassword}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSignupPassword(val);
                      if (signupErrors.password) {
                        setSignupErrors((prev) => ({
                          ...prev,
                          password: validatePassword(val, true) || '',
                        }));
                      }
                    }}
                    onBlur={() =>
                      setSignupErrors((prev) => ({
                        ...prev,
                        password: validatePassword(signupPassword, true) || '',
                      }))
                    }
                    placeholder="Create a strong password"
                    className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                      signupErrors.password
                        ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                        : 'border-slate-300 focus:border-blue-600'
                    }`}
                  />
                  {signupErrors.password && (
                    <p className="mt-1 text-xs font-medium text-red-600">
                      {signupErrors.password}
                    </p>
                  )}
                </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    College / Institution *
                  </label>
                  <input
                    type="text"
                    required
                    value={signupCollege}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSignupCollege(val);
                      if (signupErrors.college) {
                        setSignupErrors((prev) => ({
                          ...prev,
                          college: validateCollegeName(val) || '',
                        }));
                      }
                    }}
                    onBlur={() =>
                      setSignupErrors((prev) => ({
                        ...prev,
                        college: validateCollegeName(signupCollege) || '',
                      }))
                    }
                    placeholder="Enter your college or institution name"
                    className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                      signupErrors.college
                        ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                        : 'border-slate-300 focus:border-blue-600'
                    }`}
                  />
                  {signupErrors.college && (
                    <p className="mt-1 text-xs font-medium text-red-600">
                      {signupErrors.college}
                    </p>
                  )}
                </div>
              </div>

              {/* Academic Branch, Study Year & CGPA */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-slate-200 pt-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Academic Branch (Determines Event Eligibility) *
                  </label>
                  <select
                    value={signupBranch}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSignupBranch(val);
                      setSignupErrors((prev) => ({
                        ...prev,
                        branch: validateBranch(val) || '',
                      }));
                    }}
                    className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 bg-white focus:outline-none ${
                      signupErrors.branch
                        ? 'border-red-500 focus:border-red-600'
                        : 'border-slate-300 focus:border-blue-600'
                    }`}
                  >
                    {ACADEMIC_BRANCHES.filter((b) => b !== 'All Branches').map((br) => (
                      <option key={br} value={br}>
                        {br}
                      </option>
                    ))}
                  </select>
                  {signupErrors.branch && (
                    <p className="mt-1 text-xs font-medium text-red-600">
                      {signupErrors.branch}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Year *
                    </label>
                    <select
                      value={signupYear}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setSignupYear(val);
                        setSignupErrors((prev) => ({
                          ...prev,
                          year: validateStudyYear(val) || '',
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
                    >
                      {[1, 2, 3, 4, 5].map((yr) => (
                        <option key={yr} value={yr}>
                          Yr {yr}
                        </option>
                      ))}
                    </select>
                    {signupErrors.year && (
                      <p className="mt-1 text-xs font-medium text-red-600">
                        {signupErrors.year}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      CGPA *
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      required
                      value={signupCgpa}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSignupCgpa(val);
                        setSignupErrors((prev) => ({
                          ...prev,
                          cgpa: validateCgpa(val) || '',
                        }));
                      }}
                      onBlur={() =>
                        setSignupErrors((prev) => ({
                          ...prev,
                          cgpa: validateCgpa(signupCgpa) || '',
                        }))
                      }
                      className={`w-full rounded-lg border px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none ${
                        signupErrors.cgpa
                          ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                          : 'border-slate-300 focus:border-blue-600'
                      }`}
                    />
                    {signupErrors.cgpa && (
                      <p className="mt-1 text-xs font-medium text-red-600">
                        {signupErrors.cgpa}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Preferred Event Categories */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Preferred Event Categories (Select at least 1) *
                </label>
                <div className="flex flex-wrap gap-2">
                  {EVENT_CATEGORIES.map((cat) => {
                    const active = signupInterests.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleSignupInterest(cat)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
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
                {signupErrors.interests && (
                  <p className="mt-1 text-xs font-medium text-red-600">
                    {signupErrors.interests}
                  </p>
                )}
              </div>

              {/* Skills Input */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Technical &amp; Creative Skills (Comma-separated) *
                </label>
                <input
                  type="text"
                  required
                  value={signupSkillsInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSignupSkillsInput(val);
                    if (signupErrors.skills) {
                      setSignupErrors((prev) => ({
                        ...prev,
                        skills: validateSkillsList(parseSkills(val)) || '',
                      }));
                    }
                  }}
                  onBlur={() =>
                    setSignupErrors((prev) => ({
                      ...prev,
                      skills: validateSkillsList(parseSkills(signupSkillsInput)) || '',
                    }))
                  }
                  placeholder="Python, PyTorch, React, TypeScript, ROS2, Figma..."
                  className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                    signupErrors.skills
                      ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                      : 'border-slate-300 focus:border-blue-600'
                  }`}
                />
                {signupErrors.skills && (
                  <p className="mt-1 text-xs font-medium text-red-600">
                    {signupErrors.skills}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isSubmitting
                      ? 'Creating Account...'
                      : isLinkedInSignup
                      ? 'Complete Sign Up'
                      : 'Create Account'}
                  </span>
                </button>
              </div>

              {!isLinkedInSignup && <LinkedInButton label="Sign Up with LinkedIn" />}
            </form>
          )}

          {/* =================================================================
              MODE 3: ADMIN PROFILE CREATION / SIGNUP
              Appears after logging in with admin@careerra.edu & Admin@123
             ================================================================= */}
          {mode === 'admin-signup' && (
            <form onSubmit={handleAdminSignupSubmit} noValidate className="space-y-5">
              {/* Master Key Verification Notification Banner */}
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                  <KeyRound className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>Master Admin Key Authenticated (admin@careerra.edu)</span>
                </div>
                <p className="text-xs text-amber-800 leading-relaxed">
                  Please create your official Platform Administrator profile. Once registered, you will enter your registered email and password to log in as Administrator.
                </p>
              </div>

              {/* Locked Role Card */}
              <div className="rounded-lg border-2 border-indigo-200 bg-indigo-50/60 p-3.5 flex items-start gap-3">
                <div className="p-2 bg-indigo-600 text-white rounded-lg shrink-0">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-indigo-950 uppercase tracking-wide">
                      Account Role: Platform Administrator
                    </span>
                    <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase bg-indigo-200 text-indigo-800 rounded">
                      Super Admin
                    </span>
                  </div>
                  <p className="text-xs text-indigo-700">
                    Full governance access: event approval &amp; moderation, organizer verification, role management, and payment audits.
                  </p>
                </div>
              </div>

              {/* Admin Profile Form Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Administrator Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => {
                      setAdminName(e.target.value);
                      if (adminErrors.name) setAdminErrors((prev) => ({ ...prev, name: '' }));
                    }}
                    placeholder="e.g. Platform Administrator"
                    className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                      adminErrors.name
                        ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                        : 'border-slate-300 focus:border-blue-600'
                    }`}
                  />
                  {adminErrors.name && (
                    <p className="mt-1 text-xs font-medium text-red-600">{adminErrors.name}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Registered Admin Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => {
                      setAdminEmail(e.target.value);
                      if (adminErrors.email) setAdminErrors((prev) => ({ ...prev, email: '' }));
                    }}
                    placeholder="your.admin@careerra.edu"
                    className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                      adminErrors.email
                        ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                        : 'border-slate-300 focus:border-blue-600'
                    }`}
                  />
                  {adminErrors.email && (
                    <p className="mt-1 text-xs font-medium text-red-600">{adminErrors.email}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Admin Password * (min 6 characters, alphanumeric)
                  </label>
                  <input
                    type="password"
                    required
                    value={adminPassword}
                    onChange={(e) => {
                      setAdminPassword(e.target.value);
                      if (adminErrors.password) setAdminErrors((prev) => ({ ...prev, password: '' }));
                    }}
                    placeholder="Create a secure password"
                    className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                      adminErrors.password
                        ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                        : 'border-slate-300 focus:border-blue-600'
                    }`}
                  />
                  {adminErrors.password && (
                    <p className="mt-1 text-xs font-medium text-red-600">{adminErrors.password}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Confirm Admin Password *
                  </label>
                  <input
                    type="password"
                    required
                    value={adminConfirmPassword}
                    onChange={(e) => {
                      setAdminConfirmPassword(e.target.value);
                      if (adminErrors.confirmPassword) {
                        setAdminErrors((prev) => ({ ...prev, confirmPassword: '' }));
                      }
                    }}
                    placeholder="Re-enter password"
                    className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                      adminErrors.confirmPassword
                        ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                        : 'border-slate-300 focus:border-blue-600'
                    }`}
                  />
                  {adminErrors.confirmPassword && (
                    <p className="mt-1 text-xs font-medium text-red-600">
                      {adminErrors.confirmPassword}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Host Institution / College Name *
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Admin manages students of this college
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    value={adminCollege}
                    onChange={(e) => setAdminCollege(e.target.value)}
                    placeholder="e.g. IIT Bombay, GHRC, PCE"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">Quick select:</span>
                    {[
                      'IIT Bombay',
                      'GHRC',
                      'PCE',
                      'COEP Technological University',
                      'VJTI Mumbai',
                      'Careerra Governance Board',
                    ].map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setAdminCollege(col)}
                        className={`px-2 py-0.5 text-[11px] rounded border transition-colors ${
                          adminCollege === col
                            ? 'bg-indigo-100 text-indigo-900 border-indigo-300 font-semibold'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {col}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Unit / Governance Division
                  </label>
                  <input
                    type="text"
                    value={adminBranch}
                    onChange={(e) => setAdminBranch(e.target.value)}
                    placeholder="e.g. Academic Administration & Student Affairs"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-indigo-900 rounded-lg hover:bg-indigo-800 transition-colors whitespace-nowrap disabled:opacity-50 shadow-xs"
                >
                  <ShieldCheck className="h-4 w-4 text-amber-300" />
                  <span>
                    {isSubmitting ? 'Registering Admin Profile...' : 'Register Administrator Profile'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                  }}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  Cancel / Back to Log In
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
