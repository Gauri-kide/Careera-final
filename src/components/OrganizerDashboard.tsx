import React, { useState, useMemo, useRef } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from 'recharts';
import {
  Plus,
  Edit3,
  Wand2,
  CheckCircle2,
  Download,
  Trash2,
  AlertCircle,
  ShieldCheck,
  Clock,
  QrCode,
  Copy,
  Smartphone,
  ExternalLink,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import {
  CollegeEvent,
  EventCategory,
  EventRegistration,
  UserInteraction,
  UserProfile,
} from '../types';
import {
  ACADEMIC_BRANCHES,
  EVENT_CATEGORIES,
} from '../data/seedData';
import { validateEventForm } from '../lib/validation';
import { EventBannerControl, EventMedia } from './EventMedia';
import { UserAvatar } from './ProfilePhotoControl';
import { PaymentQrCode } from './PaymentQrCode';
import { buildUpiPaymentUri } from '../lib/qrCode';
import { EventTemplatePicker } from './EventTemplatePicker';
import { EventTemplateItem } from '../data/eventTemplates';

interface OrganizerDashboardProps {
  currentUser: UserProfile;
  directoryUsers?: UserProfile[];
  onRefreshStatus?: () => Promise<void>;
  events: CollegeEvent[];
  registrations: EventRegistration[];
  interactions: UserInteraction[];
  onSaveEvent: (eventData: Omit<CollegeEvent, 'createdAt' | 'updatedAt'>, isEdit: boolean) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onMarkAttendance: (registration: EventRegistration) => Promise<void>;
  onUpdateRegistrationStatus?: (
    registration: EventRegistration,
    status: 'registered' | 'attended' | 'cancelled',
    paymentStatus?: 'paid' | 'free'
  ) => Promise<void>;
  onVerifyOrganizer?: (uid: string, verified: boolean) => Promise<void>;
  onOpenAdminConsole?: () => void;
}

export const OrganizerDashboard: React.FC<OrganizerDashboardProps> = ({
  currentUser,
  directoryUsers = [],
  onRefreshStatus,
  events,
  registrations,
  interactions,
  onSaveEvent,
  onDeleteEvent,
  onMarkAttendance,
  onUpdateRegistrationStatus,
  onVerifyOrganizer,
  onOpenAdminConsole,
}) => {
  const matchedUser = useMemo(() => {
    return (directoryUsers || []).find(
      (u) =>
        (currentUser.uid && u.uid === currentUser.uid) ||
        (currentUser.email && u.email?.toLowerCase() === currentUser.email?.toLowerCase())
    );
  }, [directoryUsers, currentUser]);

  const isOrganizerVerified =
    currentUser.role === 'admin' ||
    Boolean(currentUser.organizerVerified) ||
    Boolean(matchedUser?.organizerVerified);

  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const handleCheckStatus = async () => {
    setIsCheckingStatus(true);
    try {
      if (onRefreshStatus) {
        await onRefreshStatus();
      }
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const [isFormOpen, setIsFormOpen] = useState<boolean>(isOrganizerVerified);
  const [editingEvent, setEditingEvent] = useState<CollegeEvent | null>(null);
  const [isExtractingTags, setIsExtractingTags] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const formErrorRef = useRef<HTMLDivElement>(null);
  const [selectedRosterEventId, setSelectedRosterEventId] = useState<string>('all');
  const [rosterSearch, setRosterSearch] = useState<string>('');
  const [csvExportNotice, setCsvExportNotice] = useState<string | null>(null);

  // Filter real registrations for a specific event or all events + search
  const filteredRosterRegistrations = useMemo(() => {
    let result =
      selectedRosterEventId === 'all'
        ? registrations
        : registrations.filter((r) => r.eventId === selectedRosterEventId);

    if (rosterSearch.trim()) {
      const q = rosterSearch.toLowerCase().trim();
      result = result.filter(
        (r) =>
          r.userName.toLowerCase().includes(q) ||
          r.userEmail.toLowerCase().includes(q) ||
          r.userCollege.toLowerCase().includes(q) ||
          r.userBranch.toLowerCase().includes(q) ||
          (r.transactionId && r.transactionId.toLowerCase().includes(q))
      );
    }
    return result;
  }, [selectedRosterEventId, rosterSearch, registrations]);

  const handleDownloadCsv = (targetEventId: string) => {
    const records =
      targetEventId === 'all'
        ? registrations
        : registrations.filter((r) => r.eventId === targetEventId);

    const targetEvent = events.find((e) => e.eventId === targetEventId);
    const escapeCsvCell = (val: unknown): string => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Registration ID',
      'Student Name',
      'Student Email',
      'Student Phone',
      'College',
      'Academic Branch',
      'Study Year',
      'CGPA',
      'Event ID',
      'Event Title',
      'Category',
      'Fee Paid (INR)',
      'Payment Status',
      'Transaction / UTR ID',
      'Registration Status',
      'Registered Timestamp',
    ];

    const rows = records.map((reg) => {
      const timestampStr =
        typeof reg.registeredAt === 'string'
          ? reg.registeredAt
          : new Date().toISOString();
      return [
        reg.registrationId,
        reg.userName,
        reg.userEmail,
        reg.userPhone || 'N/A',
        reg.userCollege,
        reg.userBranch,
        reg.userYear ?? 'N/A',
        reg.userCgpa ?? 'N/A',
        reg.eventId,
        reg.eventTitle,
        reg.eventCategory,
        reg.amountPaid ?? 0,
        (reg.paymentStatus || 'free').toUpperCase(),
        reg.transactionId || 'N/A',
        reg.status.toUpperCase(),
        timestampStr,
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const slug = targetEvent
      ? targetEvent.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, '')
          .slice(0, 40)
      : 'all_events';

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `careerra_registrations_${slug}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setCsvExportNotice(
      `Exported ${records.length} student registrations for "${
        targetEvent ? targetEvent.title : 'All Events'
      }"`
    );
    setTimeout(() => setCsvExportNotice(null), 4000);
  };

  // Default upcoming date helpers
  const defaultEventDate = useMemo(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 14);
    return dt.toISOString().split('T')[0];
  }, []);

  const defaultDeadlineDate = useMemo(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 7);
    return dt.toISOString().split('T')[0];
  }, []);

  const defaultCollegeSlug = useMemo(() => {
    return (
      (currentUser.college || 'careerra')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 15) || 'careerra'
    );
  }, [currentUser.college]);

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<EventCategory>('AI/ML');
  const [tagsInput, setTagsInput] = useState('');
  const [college, setCollege] = useState(currentUser.college || '');
  const [date, setDate] = useState(defaultEventDate);
  const [deadline, setDeadline] = useState(defaultDeadlineDate);
  const [venue, setVenue] = useState('Campus Computer Science Block & Auditorium');
  const [selectedBranches, setSelectedBranches] = useState<string[]>(['All Branches']);
  const [selectedYears, setSelectedYears] = useState<number[]>([1, 2, 3, 4]);
  const [cgpaMin, setCgpaMin] = useState('0.0');
  const [registrationFee, setRegistrationFee] = useState('0');
  const [upiId, setUpiId] = useState(`${defaultCollegeSlug}.fest@oksbi`);
  const [copiedUpiPreview, setCopiedUpiPreview] = useState(false);
  const [bannerUrl, setBannerUrl] = useState('');
  const [rules, setRules] = useState(
    'Open to undergraduate and postgraduate students. Valid institutional ID required.'
  );
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isTemplatePickerOpen, setIsTemplatePickerOpen] = useState(false);
  const [appliedTemplateNotice, setAppliedTemplateNotice] = useState<string | null>(null);

  const handleSelectTemplate = (
    template: EventTemplateItem,
    appCategory: EventCategory,
    categoryName: string
  ) => {
    setTitle(template.title);
    setDescription(template.description);
    setCategory(appCategory);
    setTagsInput(template.tags.join(', '));
    setRegistrationFee(String(template.fee));
    if (template.defaultVenue) {
      setVenue(template.defaultVenue);
    } else if (template.mode === 'online') {
      setVenue('Online (Webinar & Stream link shared after registration)');
    } else if (template.mode === 'hybrid') {
      setVenue('Campus Tech Auditorium & Online Stream');
    } else {
      setVenue('Campus Computer Science Block & Auditorium');
    }
    if (template.rules) {
      setRules(template.rules);
    }
    const collegeSlug = (currentUser.college || college || 'careerra')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 15) || 'careerra';
    if (!upiId || !upiId.includes('@')) {
      setUpiId(`${collegeSlug}.fest@oksbi`);
    }
    setFormErrors({});
    setAppliedTemplateNotice(
      `Loaded "${template.title}" template (${categoryName})! Title, curriculum, tags, fee (₹${template.fee}), and live UPI QR code are ready.`
    );
  };

  React.useEffect(() => {
    if (isOrganizerVerified) {
      setIsFormOpen(true);
    }
  }, [isOrganizerVerified]);

  const openCreateForm = () => {
    if (!isOrganizerVerified) return;
    setEditingEvent(null);
    setTitle('');
    setDescription('');
    setCategory('AI/ML');
    setTagsInput('');
    setCollege(currentUser.college || '');
    setDate(defaultEventDate);
    setDeadline(defaultDeadlineDate);
    setVenue('Campus Computer Science Block & Auditorium');
    setSelectedBranches(['All Branches']);
    setSelectedYears([1, 2, 3, 4]);
    setCgpaMin('0.0');
    setRegistrationFee('0');
    const collegeSlug = (currentUser.college || 'careerra')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 15) || 'careerra';
    setUpiId(`${collegeSlug}.fest@oksbi`);
    setBannerUrl('');
    setRules(
      'Open to undergraduate and postgraduate students. Valid institutional ID required.'
    );
    setFormErrors({});
    setSubmitError(null);
    setAppliedTemplateNotice(null);
    setIsTemplatePickerOpen(false);
    setIsFormOpen(true);
  };

  const openEditForm = (evt: CollegeEvent) => {
    if (!isOrganizerVerified) return;
    setEditingEvent(evt);
    setAppliedTemplateNotice(null);
    setIsTemplatePickerOpen(false);
    setTitle(evt.title);
    setDescription(evt.description);
    setCategory(evt.category);
    setTagsInput(evt.tags.join(', '));
    setCollege(evt.college);
    setDate(evt.date);
    setDeadline(evt.deadline);
    setVenue(evt.venue);
    setSelectedBranches(evt.eligibilityBranches);
    setSelectedYears(evt.eligibilityYears);
    setCgpaMin(String(evt.cgpaMin));
    setRegistrationFee(String(evt.registrationFee));
    setUpiId(evt.upiId || '');
    setBannerUrl(evt.bannerUrl || '');
    setRules(evt.rules);
    setFormErrors({});
    setSubmitError(null);
    setIsFormOpen(true);
  };

  const handleExtractNlpTags = async () => {
    if (!title.trim() && !description.trim()) return;
    setIsExtractingTags(true);
    try {
      const response = await fetch('/api/nlp/extract-tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description, category }),
      });
      if (response.ok) {
        const data = (await response.json()) as { tags?: string[] };
        if (data.tags && data.tags.length > 0) {
          setTagsInput(data.tags.join(', '));
          setFormErrors((prev) => ({ ...prev, tags: '' }));
        }
      }
    } catch (err) {
      console.error('NLP tag extraction error:', err);
    } finally {
      setIsExtractingTags(false);
    }
  };

  const toggleBranch = (branch: string) => {
    if (branch === 'All Branches') {
      setSelectedBranches(['All Branches']);
      setFormErrors((prev) => ({ ...prev, eligibilityBranches: '' }));
      return;
    }
    setSelectedBranches((prev) => {
      const withoutAll = prev.filter((b) => b !== 'All Branches');
      if (withoutAll.includes(branch)) {
        const next = withoutAll.filter((b) => b !== branch);
        return next.length === 0 ? ['All Branches'] : next;
      }
      return [...withoutAll, branch];
    });
    setFormErrors((prev) => ({ ...prev, eligibilityBranches: '' }));
  };

  const toggleYear = (yr: number) => {
    setSelectedYears((prev) => {
      if (prev.includes(yr)) {
        const next = prev.filter((y) => y !== yr);
        return next.length === 0 ? [yr] : next;
      }
      return [...prev, yr].sort();
    });
    setFormErrors((prev) => ({ ...prev, eligibilityYears: '' }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      let parsedTags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t.length > 0)
        .slice(0, 10);

      // If user didn't type tags manually, auto-extract from title & description
      if (parsedTags.length === 0 && (title.trim() || description.trim())) {
        try {
          const res = await fetch('/api/nlp/extract-tags', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, description, category }),
          });
          if (res.ok) {
            const json = (await res.json()) as { tags?: string[] };
            if (json.tags && json.tags.length > 0) {
              parsedTags = json.tags;
            }
          }
        } catch {
          // fallback to category
        }
      }

      const finalTags = parsedTags.length > 0 ? parsedTags : [category];

      const validationErrors = validateEventForm({
        title,
        college,
        category,
        venue,
        date,
        deadline,
        registrationFee,
        upiId,
        cgpaMin,
        description,
        tags: finalTags,
        eligibilityBranches: selectedBranches,
        eligibilityYears: selectedYears,
        rules,
      });

      if (Object.keys(validationErrors).length > 0) {
        setFormErrors(validationErrors);
        // Build a human-readable summary of what needs to be fixed
        const fieldLabels: Record<string, string> = {
          title: 'Event Title',
          college: 'College / Institution',
          venue: 'Venue',
          date: 'Event Date',
          deadline: 'Registration Deadline',
          registrationFee: 'Registration Fee',
          upiId: 'UPI ID',
          cgpaMin: 'Minimum CGPA',
          description: 'Event Description',
          tags: 'Tags',
          eligibilityBranches: 'Eligible Branches',
          eligibilityYears: 'Eligible Years',
          rules: 'Rules & Guidelines',
        };
        const errorList = Object.entries(validationErrors)
          .map(([field, msg]) => `• ${fieldLabels[field] || field}: ${msg}`)
          .join('\n');
        setSubmitError(`Please fix the following before publishing:\n${errorList}`);
        // Scroll to error summary
        setTimeout(() => {
          formErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 50);
        return;
      }

      setFormErrors({});
      setSubmitError(null);

      const eventPayload: Omit<CollegeEvent, 'createdAt' | 'updatedAt'> = {
        eventId: editingEvent ? editingEvent.eventId : `evt_${Date.now()}`,
        title: title.trim(),
        description: description.trim(),
        category,
        tags: finalTags,
        organizerId: editingEvent ? editingEvent.organizerId : currentUser.uid,
        organizerName: editingEvent ? editingEvent.organizerName : currentUser.displayName,
        college: college.trim(),
        date: date.trim(),
        venue: venue.trim(),
        eligibilityBranches: selectedBranches,
        eligibilityYears: selectedYears,
        cgpaMin: Math.min(10, Math.max(0, parseFloat(cgpaMin) || 0)),
        registrationFee: Math.max(0, parseInt(registrationFee, 10) || 0),
        upiId: upiId.trim() || undefined,
        deadline: deadline.trim(),
        rules: rules.trim(),
        moderationStatus: editingEvent ? editingEvent.moderationStatus : 'approved',
        registeredCount: editingEvent ? editingEvent.registeredCount : 0,
        bannerUrl: bannerUrl.trim(),
        imageKey:
          category === 'Robotics'
            ? 'robotics'
            : category === 'Design' || category === 'Cultural'
            ? 'cultural'
            : 'hackathon',
      };

      await onSaveEvent(eventPayload, Boolean(editingEvent));
      setIsFormOpen(false);
      setEditingEvent(null);
      setSubmitError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSubmitError(`Publish failed: ${msg}. Your event was saved locally.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Dynamic UPI Payment & QR Code generator preview for published events
  const previewFee = Math.max(0, parseInt(registrationFee, 10) || 0);
  const previewUpiId =
    (upiId && upiId.trim()) ||
    `${(college || 'careerra').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 15) || 'careerra'}.fest@oksbi`;

  const previewUpiUri = useMemo(() => {
    return buildUpiPaymentUri({
      upiId: previewUpiId,
      payeeName: college || 'Careerra Host College',
      amount: previewFee,
      note: `Reg: ${(title || 'Campus Event').slice(0, 30)}`,
    });
  }, [college, previewFee, previewUpiId, title]);

  // Compute Category Analytics dynamically from real events and registrations
  const categoryChartData = useMemo(() => {
    return EVENT_CATEGORIES.map((cat) => {
      const catEvents = events.filter((e) => e.category === cat);
      const totalReg = catEvents.reduce((sum, e) => sum + (e.registeredCount || 0), 0);
      return {
        category: cat,
        eventsCount: catEvents.length,
        registrations: totalReg,
      };
    });
  }, [events]);

  // Compute Timeline Analytics dynamically from real events, registrations, and interactions
  const timelineChartData = useMemo(() => {
    const byDate = new Map<string, { date: string; views: number; registrations: number }>();

    events.forEach((evt) => {
      const key = evt.date || 'Scheduled';
      const entry = byDate.get(key) || { date: key, views: 0, registrations: 0 };
      entry.registrations += evt.registeredCount || 0;
      byDate.set(key, entry);
    });

    interactions.forEach((intItem) => {
      const evt = events.find((e) => e.eventId === intItem.eventId);
      const key =
        evt?.date ||
        (typeof intItem.timestamp === 'string'
          ? intItem.timestamp.slice(0, 10)
          : new Date().toISOString().slice(0, 10));
      const entry = byDate.get(key) || { date: key, views: 0, registrations: 0 };
      if (intItem.type === 'view' || intItem.type === 'click' || intItem.type === 'feedback') {
        entry.views += 1;
      }
      byDate.set(key, entry);
    });

    const sorted = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
    if (sorted.length === 0) {
      return [{ date: new Date().toISOString().slice(0, 10), views: 0, registrations: 0 }];
    }
    return sorted;
  }, [events, interactions]);

  const totalRegistrationsCount = useMemo(
    () => events.reduce((sum, e) => sum + (e.registeredCount || 0), 0),
    [events]
  );

  const approvedEventsCount = useMemo(
    () => events.filter((e) => e.moderationStatus === 'approved').length,
    [events]
  );

  const viewInteractionsCount = useMemo(
    () => interactions.filter((i) => i.type === 'view' || i.type === 'click').length,
    [interactions]
  );

  const conversionRate = useMemo(() => {
    if (totalRegistrationsCount === 0) return '0.0%';
    const denom = Math.max(totalRegistrationsCount, viewInteractionsCount);
    return `${Math.min(100, ((totalRegistrationsCount / denom) * 100)).toFixed(1)}%`;
  }, [totalRegistrationsCount, viewInteractionsCount]);

  const totalRevenueCollected = useMemo(() => {
    return registrations
      .filter((r) => r.status !== 'cancelled')
      .reduce((sum, r) => sum + Number(r.amountPaid || 0), 0);
  }, [registrations]);

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-3.5">
          <UserAvatar
            displayName={currentUser.displayName}
            photoUrl={currentUser.photoUrl}
            size="lg"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-black tracking-tight text-slate-900 font-['Outfit']">
                Organizer Analytics &amp; Event Operations
              </h1>
              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold ${
                  isOrganizerVerified ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {isOrganizerVerified ? (
                  <>
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    <span>Verified by Admin</span>
                  </>
                ) : (
                  <>
                    <Clock className="h-4 w-4 text-amber-600" />
                    <span>Pending Admin Verification</span>
                  </>
                )}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-600">
              {currentUser.displayName} · {currentUser.college}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={!isOrganizerVerified}
          onClick={openCreateForm}
          title={
            isOrganizerVerified
              ? 'Publish a new inter-college event'
              : 'College Organizer account must be verified by Admin before publishing events'
          }
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-[#0f172a] rounded-xl hover:bg-amber-500 hover:text-slate-950 transition-all shadow-xs whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed font-['Outfit']"
        >
          <Plus className="h-4 w-4" />
          <span>
            {isOrganizerVerified
              ? 'Publish New Inter-College Event'
              : 'Awaiting Admin Verification'}
          </span>
        </button>
      </div>

      {/* Admin Verification Gate Banner for Unverified Organizers */}
      {!isOrganizerVerified && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Clock className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-bold text-amber-950">
                College Organizer Must Be Verified by Admin Before Publishing Events
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                Your College Organizer account (<strong>{currentUser.displayName}</strong> · <strong>{currentUser.email || 'organizer@iitb.ac.in'}</strong> · <strong>{currentUser.college}</strong>) is awaiting verification by the Platform Administrator. Verify this account in the Admin Console to unlock publishing inter-college events with custom banners.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <span className="text-xs font-mono font-semibold text-amber-900 whitespace-nowrap">
              Status: PENDING VERIFICATION
            </span>
            <button
              type="button"
              disabled={isCheckingStatus}
              onClick={handleCheckStatus}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 transition-colors shadow-xs disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`} />
              <span>{isCheckingStatus ? 'Checking...' : 'Check Verification'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Real-Time KPI Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="border border-slate-200 bg-white rounded-lg p-5">
          <div className="text-xs text-slate-500">Total Published Events</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {events.length}
          </div>
          <div className="mt-1 text-xs text-emerald-700">
            {approvedEventsCount} Approved in Discovery Feed
          </div>
        </div>

        <div className="border border-slate-200 bg-white rounded-lg p-5">
          <div className="text-xs text-slate-500">Student Registrations</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {totalRegistrationsCount.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Confirmed student sign-ups
          </div>
        </div>

        <div className="border border-slate-200 bg-white rounded-lg p-5">
          <div className="text-xs text-slate-500">Registration Fee Revenue</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            ₹{totalRevenueCollected.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Verified via QR scan &amp; payment
          </div>
        </div>

        <div className="border border-slate-200 bg-white rounded-lg p-5">
          <div className="text-xs text-slate-500">Registration Conversion Rate</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {conversionRate}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {interactions.length} total activity signals
          </div>
        </div>
      </div>

      {/* Create / Edit Event Panel */}
      {isFormOpen && (
        <div className="border border-slate-300 bg-white rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {editingEvent ? `Edit Event: ${editingEvent.title}` : 'Publish New Inter-College Event'}
              </h2>
              <p className="text-xs text-slate-500">
                Published events are immediately indexed for student discovery and personalized recommendations.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Cancel
            </button>
          </div>

          {/* Validation error summary — scrolled to automatically on submit */}
          <div ref={formErrorRef}>
            {submitError && (
              <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800">
                <div className="flex items-center gap-2 font-semibold mb-2">
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                  <span>Cannot publish — please fix the following:</span>
                </div>
                <pre className="whitespace-pre-wrap font-sans leading-5">{submitError.replace('Please fix the following before publishing:\n', '')}</pre>
              </div>
            )}
          </div>

          {Object.keys(formErrors).length > 0 && !submitError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              <span>Please fix the highlighted validation errors before publishing.</span>
            </div>
          )}

          {/* Pre-Configured Event Templates Selector */}
          {!editingEvent && (
            <EventTemplatePicker
              isOpen={isTemplatePickerOpen}
              onToggle={() => setIsTemplatePickerOpen((prev) => !prev)}
              onClose={() => setIsTemplatePickerOpen(false)}
              onSelectTemplate={handleSelectTemplate}
              currentTitle={title}
            />
          )}

          {appliedTemplateNotice && (
            <div className="flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 shadow-2xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{appliedTemplateNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setAppliedTemplateNotice(null)}
                className="text-emerald-700 hover:text-emerald-950 text-[11px] font-bold underline ml-2 shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {/* Event Banner Upload, Generator & URL Control for this particular event */}
            <EventBannerControl
              title={title}
              college={college}
              date={date}
              category={category}
              bannerUrl={bannerUrl}
              onChange={(newBanner) => setBannerUrl(newBanner)}
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Event Title (3 – 160 chars) *
                  </label>
                  {!editingEvent && (
                    <button
                      type="button"
                      onClick={() => setIsTemplatePickerOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-900 transition-colors"
                    >
                      <Sparkles className="h-3 w-3 text-blue-600" />
                      <span>{isTemplatePickerOpen ? 'Hide Templates' : 'Choose from 30+ Templates'}</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={160}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setFormErrors((prev) => ({ ...prev, title: '' }));
                  }}
                  placeholder="Enter the event title (or click Choose from 30+ Templates above)"
                  className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                    formErrors.title
                      ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                      : 'border-slate-300 focus:border-blue-600'
                  }`}
                />
                {formErrors.title && (
                  <p className="mt-1 text-xs font-medium text-red-600">{formErrors.title}</p>
                )}

                {/* Popular template quick suggestions */}
                {!editingEvent && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <span className="flex items-center gap-1 text-slate-700 font-semibold text-[11px]">
                      <Sparkles className="h-3 w-3 text-blue-600" />
                      Quick Templates:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectTemplate(
                          {
                            title: 'Deep Learning Workshop: Neural Networks from Scratch',
                            description:
                              'Master the fundamentals of neural networks and deep learning. This hands-on workshop covers backpropagation, activation functions, and practical implementation using PyTorch.',
                            tags: ['machine learning', 'deep learning', 'neural networks', 'python', 'ai'],
                            capacity: 80,
                            fee: 500,
                            mode: 'offline',
                            defaultVenue: 'Advanced Computing Lab, Block B',
                            rules: '1. Bring your personal laptop with Python 3.10+ and PyTorch.\n2. College ID required.',
                          },
                          'AI/ML',
                          'AI & Machine Learning'
                        );
                      }}
                      className="rounded bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 px-2 py-0.5 text-[11px] transition-colors"
                    >
                      Deep Learning (₹500)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectTemplate(
                          {
                            title: 'Full-Stack Web Development with React & Node.js',
                            description:
                              'Master modern full-stack web development using React for frontend and Node.js for backend. Cover component design, state management, REST APIs, databases, and deployment.',
                            tags: ['web development', 'frontend', 'backend', 'javascript', 'react'],
                            capacity: 100,
                            fee: 400,
                            mode: 'offline',
                            defaultVenue: 'Innovation Hub, Main Campus',
                            rules: '1. GitHub repo mandatory.\n2. Vercel/Netlify live deployment.',
                          },
                          'Web Dev',
                          'Web Development'
                        );
                      }}
                      className="rounded bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 px-2 py-0.5 text-[11px] transition-colors"
                    >
                      Full-Stack React (₹400)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectTemplate(
                          {
                            title: 'AWS Essentials: EC2, S3, and RDS',
                            description:
                              'Get started with Amazon Web Services. Cover core services: EC2 for computing, S3 for storage, RDS for databases. Learn security best practices, cost optimization, and monitoring.',
                            tags: ['cloud computing', 'aws', 'devops', 'infrastructure'],
                            capacity: 95,
                            fee: 400,
                            mode: 'hybrid',
                            defaultVenue: 'Cloud Computing Lab & Live Portal',
                            rules: '1. Sandbox accounts provided.\n2. Follow least privilege.',
                          },
                          'Web Dev',
                          'Cloud & DevOps'
                        );
                      }}
                      className="rounded bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 px-2 py-0.5 text-[11px] transition-colors"
                    >
                      AWS Cloud (₹400)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectTemplate(
                          {
                            title: 'Flutter App Development: From Zero to Hero',
                            description:
                              'Learn cross-platform mobile development with Flutter. Build beautiful, fast mobile apps for iOS and Android. Cover widgets, state management, navigation, and APIs.',
                            tags: ['mobile apps', 'flutter', 'app development', 'android', 'ios'],
                            capacity: 75,
                            fee: 500,
                            mode: 'offline',
                            defaultVenue: 'Mobile App Incubator, Block D',
                            rules: '1. Flutter SDK configured beforehand.\n2. Test on physical phone or emulator.',
                          },
                          'Web Dev',
                          'Mobile Development'
                        );
                      }}
                      className="rounded bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 px-2 py-0.5 text-[11px] transition-colors"
                    >
                      Flutter Mobile (₹500)
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsTemplatePickerOpen(true)}
                      className="text-blue-700 font-semibold hover:underline text-[11px]"
                    >
                      All 30+ Templates →
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value as EventCategory);
                    setFormErrors((prev) => ({ ...prev, category: '' }));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
                >
                  {EVENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {formErrors.category && (
                  <p className="mt-1 text-xs font-medium text-red-600">{formErrors.category}</p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Event Description &amp; Scope (10 – 2,500 chars) *
              </label>
              <textarea
                required
                minLength={10}
                maxLength={2500}
                rows={3}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setFormErrors((prev) => ({ ...prev, description: '' }));
                }}
                placeholder="Describe the event tracks, tools, judging criteria, and learning outcomes..."
                className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                  formErrors.description
                    ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                    : 'border-slate-300 focus:border-blue-600'
                }`}
              />
              {formErrors.description && (
                <p className="mt-1 text-xs font-medium text-red-600">
                  {formErrors.description}
                </p>
              )}
            </div>

            {/* NLP Tag Extraction Bar */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Skill &amp; Topic Tags (Comma-separated, max 10) *
                </label>
                <button
                  type="button"
                  onClick={handleExtractNlpTags}
                  disabled={isExtractingTags || (!title && !description)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-800 disabled:opacity-40"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>
                    {isExtractingTags
                      ? 'Extracting Keywords...'
                      : 'Auto-Extract Keywords from Description'}
                  </span>
                </button>
              </div>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => {
                  setTagsInput(e.target.value);
                  setFormErrors((prev) => ({ ...prev, tags: '' }));
                }}
                placeholder="Python, PyTorch, React, Robotics, UI/UX (or leave blank to auto-extract)"
                className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                  formErrors.tags
                    ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                    : 'border-slate-300 focus:border-blue-600'
                }`}
              />
              {formErrors.tags && (
                <p className="mt-1 text-xs font-medium text-red-600">{formErrors.tags}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Host College *
                </label>
                <input
                  type="text"
                  required
                  value={college}
                  onChange={(e) => {
                    setCollege(e.target.value);
                    setFormErrors((prev) => ({ ...prev, college: '' }));
                  }}
                  placeholder="Host College Name"
                  className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                    formErrors.college
                      ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                      : 'border-slate-300 focus:border-blue-600'
                  }`}
                />
                {formErrors.college && (
                  <p className="mt-1 text-xs font-medium text-red-600">{formErrors.college}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Campus Venue *
                </label>
                <input
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => {
                    setVenue(e.target.value);
                    setFormErrors((prev) => ({ ...prev, venue: '' }));
                  }}
                  placeholder="Auditorium / Lab / Online"
                  className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                    formErrors.venue
                      ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                      : 'border-slate-300 focus:border-blue-600'
                  }`}
                />
                {formErrors.venue && (
                  <p className="mt-1 text-xs font-medium text-red-600">{formErrors.venue}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Event Date *
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setFormErrors((prev) => ({ ...prev, date: '', deadline: '' }));
                  }}
                  className={`w-full rounded-lg border px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none ${
                    formErrors.date
                      ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                      : 'border-slate-300 focus:border-blue-600'
                  }`}
                />
                {formErrors.date && (
                  <p className="mt-1 text-xs font-medium text-red-600">{formErrors.date}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Registration Deadline *
                </label>
                <input
                  type="date"
                  required
                  value={deadline}
                  onChange={(e) => {
                    setDeadline(e.target.value);
                    setFormErrors((prev) => ({ ...prev, deadline: '' }));
                  }}
                  className={`w-full rounded-lg border px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none ${
                    formErrors.deadline
                      ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                      : 'border-slate-300 focus:border-blue-600'
                  }`}
                />
                {formErrors.deadline && (
                  <p className="mt-1 text-xs font-medium text-red-600">{formErrors.deadline}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Minimum CGPA Cutoff (0.0 – 10.0) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="10"
                  value={cgpaMin}
                  onChange={(e) => {
                    setCgpaMin(e.target.value);
                    setFormErrors((prev) => ({ ...prev, cgpaMin: '' }));
                  }}
                  className={`w-full rounded-lg border px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none ${
                    formErrors.cgpaMin
                      ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                      : 'border-slate-300 focus:border-blue-600'
                  }`}
                />
                {formErrors.cgpaMin && (
                  <p className="mt-1 text-xs font-medium text-red-600">{formErrors.cgpaMin}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Eligible Study Years *
                </label>
                <div className="flex items-center gap-2 pt-1">
                  {[1, 2, 3, 4].map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => toggleYear(yr)}
                      className={`px-3 py-1.5 text-xs font-mono tabular-nums rounded-md border transition-colors whitespace-nowrap ${
                        selectedYears.includes(yr)
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      Yr {yr}
                    </button>
                  ))}
                </div>
                {formErrors.eligibilityYears && (
                  <p className="mt-1 text-xs font-medium text-red-600">
                    {formErrors.eligibilityYears}
                  </p>
                )}
              </div>
            </div>

            {/* Registration Fee & UPI Payment Integration (Linked to QR Code for Student Registrations) */}
            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200/60 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-blue-600 text-white shadow-xs">
                    <QrCode className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Registration Fee &amp; UPI ID Payment QR Integration
                    </h3>
                    <p className="text-xs text-slate-600">
                      Link your college UPI ID to automatically generate a scannable payment QR code for registering students
                    </p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Linked to Student QR Payment</span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left column: Fee & UPI ID inputs */}
                <div className="lg:col-span-7 space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Registration Fee (INR) *
                      </label>
                      <div className="flex items-center gap-1">
                        {[0, 99, 199, 299, 499].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => {
                              setRegistrationFee(String(amt));
                              setFormErrors((prev) => ({ ...prev, registrationFee: '', upiId: '' }));
                            }}
                            className={`px-2 py-0.5 text-[11px] rounded border font-mono transition-colors ${
                              registrationFee === String(amt)
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {amt === 0 ? 'Free (₹0)' : `₹${amt}`}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="relative">
                      <span className="absolute left-3.5 top-2.5 text-sm font-semibold text-slate-500 font-mono">
                        ₹
                      </span>
                      <input
                        type="number"
                        min="0"
                        max="100000"
                        value={registrationFee}
                        onChange={(e) => {
                          setRegistrationFee(e.target.value);
                          setFormErrors((prev) => ({ ...prev, registrationFee: '', upiId: '' }));
                        }}
                        placeholder="0 for free entry pass"
                        className={`w-full rounded-lg border pl-8 pr-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white focus:outline-none ${
                          formErrors.registrationFee
                            ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                            : 'border-slate-300 focus:border-blue-600'
                        }`}
                      />
                    </div>
                    {formErrors.registrationFee && (
                      <p className="mt-1 text-xs font-medium text-red-600">
                        {formErrors.registrationFee}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      College Organizer UPI ID (Linked to QR Code) {previewFee > 0 ? '*' : '(Optional for Free Events)'}
                    </label>
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => {
                        setUpiId(e.target.value);
                        setFormErrors((prev) => ({ ...prev, upiId: '' }));
                      }}
                      placeholder="e.g., fest2026@oksbi or college.events@icici"
                      className={`w-full rounded-lg border px-3.5 py-2 text-sm font-mono text-slate-900 bg-white focus:outline-none ${
                        formErrors.upiId
                          ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                          : 'border-slate-300 focus:border-blue-600'
                      }`}
                    />
                    {formErrors.upiId && (
                      <p className="mt-1 text-xs font-medium text-red-600">{formErrors.upiId}</p>
                    )}

                    {/* Quick Bank Handle Suggestions */}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span>Quick Handles:</span>
                      {['@oksbi', '@okhdfcbank', '@icici', '@paytm', '@ybl'].map((handle) => (
                        <button
                          key={handle}
                          type="button"
                          onClick={() => {
                            const base = (upiId.split('@')[0] || (college || 'careerra').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 15) || 'careerra');
                            setUpiId(`${base}${handle}`);
                            setFormErrors((prev) => ({ ...prev, upiId: '' }));
                          }}
                          className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:border-blue-400 hover:text-blue-700 font-mono transition-colors"
                        >
                          {handle}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                      Students who register will be shown this UPI ID and QR code to pay the entry fee. Upon payment confirmation, their registration is saved to your organizer roster and the admin ledger.
                    </p>
                  </div>
                </div>

                {/* Right column: Interactive Real-Time Scannable Payment QR Code Preview */}
                <div className="lg:col-span-5 rounded-lg border border-slate-300 bg-white p-4 flex flex-col items-center justify-between text-center space-y-3 shadow-xs">
                  <div className="w-full flex items-center justify-between border-b border-slate-100 pb-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <QrCode className="h-3.5 w-3.5 text-blue-600" />
                      <span>Live Registration QR Preview</span>
                    </div>
                    <span className="text-xs font-mono font-bold text-emerald-700">
                      {previewFee === 0 ? '₹0 Free Pass' : `₹${previewFee}`}
                    </span>
                  </div>

                  <PaymentQrCode
                    upiId={previewUpiId}
                    payeeName={college || 'Host College'}
                    amount={previewFee}
                    eventName={title || 'Campus Event'}
                    size="sm"
                    showDirectPayLink={true}
                    showDownloadButton={true}
                    showUpiIdCopy={true}
                    className="w-full border-0 shadow-none p-0"
                  />

                  <p className="text-[11px] text-slate-500 italic">
                    Registered students will scan this exact ISO-standard QR code with GPay, PhonePe, or Paytm to pay the entry fee.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Eligible Academic Branches *
              </label>
              <div className="flex flex-wrap gap-2">
                {ACADEMIC_BRANCHES.map((branch) => {
                  const active = selectedBranches.includes(branch);
                  return (
                    <button
                      key={branch}
                      type="button"
                      onClick={() => toggleBranch(branch)}
                      className={`px-3 py-1.5 text-xs rounded-md border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {branch}
                    </button>
                  );
                })}
              </div>
              {formErrors.eligibilityBranches && (
                <p className="mt-1 text-xs font-medium text-red-600">
                  {formErrors.eligibilityBranches}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Participation Rules &amp; Guidelines (5 – 1,500 chars) *
              </label>
              <textarea
                rows={2}
                required
                value={rules}
                onChange={(e) => {
                  setRules(e.target.value);
                  setFormErrors((prev) => ({ ...prev, rules: '' }));
                }}
                className={`w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 focus:outline-none ${
                  formErrors.rules
                    ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                    : 'border-slate-300 focus:border-blue-600'
                }`}
              />
              {formErrors.rules && (
                <p className="mt-1 text-xs font-medium text-red-600">{formErrors.rules}</p>
              )}
            </div>

            {submitError && (
              <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-xs text-red-900 space-y-1.5 shadow-xs">
                <div className="flex items-center gap-2 font-bold text-red-800">
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                  <span>Please address the following items to publish:</span>
                </div>
                <div className="whitespace-pre-wrap font-sans text-xs text-red-700 pl-6 leading-relaxed">
                  {submitError.replace('Please fix the following before publishing:\n', '')}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap disabled:opacity-50"
              >
                {isSubmitting
                  ? 'Saving Event...'
                  : editingEvent
                  ? 'Save Event Changes'
                  : 'Publish Event'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Recharts Visualizations (Computed from Real Data) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Registrations & Discovery Views by Date */}
        <div className="border border-slate-200 bg-white rounded-lg p-6">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">
              Registrations &amp; Discovery Views by Date
            </h2>
            <p className="text-xs text-slate-500">
              Live student registrations and event views across scheduled dates
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="views"
                  name="Discovery Views"
                  stroke="#94a3b8"
                  fill="#f1f5f9"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="registrations"
                  name="Confirmed Registrations"
                  stroke="#2563eb"
                  fill="#dbeafe"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Category Distribution */}
        <div className="border border-slate-200 bg-white rounded-lg p-6">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">
              Registrations by Event Category
            </h2>
            <p className="text-xs text-slate-500">
              Distribution of student participation across technical and cultural tracks
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="registrations"
                  name="Registered Students"
                  fill="#0f172a"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Published Events Management Table */}
      <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Published Event Catalog</h2>
            <p className="text-xs text-slate-500">
              Manage published events, export student registration rosters, or update event details
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Showing {events.length} events
          </span>
        </div>

        {events.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              No events have been published yet.
            </p>
            <p className="text-xs text-slate-500">
              Click &ldquo;Publish New Event&rdquo; above to create your first inter-college hackathon, workshop, or fest.
            </p>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>Publish First Event</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Event Banner, Title &amp; Host</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Schedule</th>
                  <th className="py-3 px-4">Min CGPA</th>
                  <th className="py-3 px-4 text-right">Registrations &amp; Fee Revenue</th>
                  <th className="py-3 px-4">Moderation</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {events.map((evt) => {
                  const eventRevenue = registrations
                    .filter((r) => r.eventId === evt.eventId && r.status !== 'cancelled')
                    .reduce((sum, r) => sum + Number(r.amountPaid || 0), 0);
                  return (
                  <tr key={evt.eventId} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-20 rounded overflow-hidden shrink-0 border border-slate-200">
                          <EventMedia
                            category={evt.category}
                            imageKey={evt.imageKey}
                            bannerUrl={evt.bannerUrl}
                            title={evt.title}
                            className="h-11 w-20"
                          />
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">{evt.title}</div>
                          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span>{evt.college}</span>
                            <span>·</span>
                            <span>{evt.venue}</span>
                            <span>·</span>
                            <span className="font-mono font-semibold text-slate-700">
                              {evt.registrationFee === 0 ? 'Free Entry' : `₹${evt.registrationFee}`}
                            </span>
                            {evt.upiId ? (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                                <QrCode className="h-3 w-3" />
                                <span>UPI: {evt.upiId}</span>
                              </span>
                            ) : (
                              evt.registrationFee > 0 && (
                                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                                  <QrCode className="h-3 w-3" />
                                  <span>Default QR</span>
                                </span>
                              )
                            )}
                            {evt.bannerUrl ? (
                              <span className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                Banner
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {evt.category}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {evt.date}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {evt.cgpaMin.toFixed(1)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-slate-900">
                        {evt.registeredCount} registered
                      </div>
                      <div className="text-xs font-semibold text-emerald-700">
                        ₹{eventRevenue.toLocaleString()} paid
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          evt.moderationStatus === 'approved'
                            ? 'text-emerald-700'
                            : evt.moderationStatus === 'pending'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {evt.moderationStatus === 'approved'
                          ? 'Approved'
                          : evt.moderationStatus === 'pending'
                          ? 'Pending Review'
                          : 'Rejected'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRosterEventId(evt.eventId);
                            handleDownloadCsv(evt.eventId);
                          }}
                          title={`Export registered students for ${evt.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Download CSV</span>
                        </button>
                        <button
                          type="button"
                          disabled={!isOrganizerVerified}
                          onClick={() => openEditForm(evt)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap disabled:opacity-40"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Banner / Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEvent(evt.eventId)}
                          title="Delete Event"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 bg-red-50 rounded-md hover:bg-red-100 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Student Registrations Roster with Specific Event Selector & Download CSV */}
      <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Student Registration Roster &amp; CSV Export
            </h2>
            <p className="text-xs text-slate-500">
              Select a specific event to inspect registered students, verify attendance, or download a CSV roster
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={rosterSearch}
              onChange={(e) => setRosterSearch(e.target.value)}
              placeholder="Search by student, email, UTR..."
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none w-48"
            />

            <select
              aria-label="Select Event for Registration Roster and CSV Export"
              value={selectedRosterEventId}
              onChange={(e) => setSelectedRosterEventId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none max-w-xs truncate"
            >
              <option value="all">All Recorded Registrations ({registrations.length})</option>
              {events.map((evt) => (
                <option key={evt.eventId} value={evt.eventId}>
                  {evt.title} ({evt.college})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => handleDownloadCsv(selectedRosterEventId)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download CSV</span>
            </button>
          </div>
        </div>

        {csvExportNotice && (
          <div className="px-6 py-2.5 bg-emerald-50 border-b border-emerald-200 text-xs font-medium text-emerald-800 flex items-center justify-between">
            <span>{csvExportNotice}</span>
            <span className="font-mono text-[11px]">UTF-8 CSV</span>
          </div>
        )}

        {filteredRosterRegistrations.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">
              No student registrations recorded yet for the selected filter.
            </p>
            <p className="text-xs text-slate-500">
              When students register for your published events, their details will appear here for attendance verification and CSV export.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Student Details &amp; Contact</th>
                  <th className="py-3 px-4">College &amp; Academic Profile</th>
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-4">QR Fee Payment &amp; UTR</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Attendance Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredRosterRegistrations.map((reg) => (
                  <tr key={reg.registrationId} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{reg.userName}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {reg.userEmail}
                        {reg.userPhone ? ` · ${reg.userPhone}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      <div className="font-medium text-slate-900">{reg.userCollege}</div>
                      <div>
                        {reg.userBranch}
                        {reg.userYear ? ` · Yr ${reg.userYear}` : ''}
                        {reg.userCgpa !== undefined ? ` · CGPA ${Number(reg.userCgpa).toFixed(1)}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-900">
                      <div>{reg.eventTitle}</div>
                      <div className="text-slate-500">{reg.eventCategory}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums">
                      <div
                        className={`font-semibold ${
                          reg.paymentStatus === 'paid'
                            ? 'text-emerald-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {reg.paymentStatus === 'paid' || (reg.amountPaid && reg.amountPaid > 0)
                          ? `PAID ₹${reg.amountPaid ?? 0}`
                          : 'FREE (₹0)'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {reg.transactionId ? `UTR: ${reg.transactionId}` : 'Verified'}
                      </div>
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
                      <div className="inline-flex items-center gap-1.5">
                        {reg.status === 'registered' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                if (onUpdateRegistrationStatus) {
                                  onUpdateRegistrationStatus(reg, 'attended');
                                } else {
                                  onMarkAttendance(reg);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 transition-colors whitespace-nowrap"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Mark Attended</span>
                            </button>
                            {onUpdateRegistrationStatus && (
                              <button
                                type="button"
                                onClick={() => onUpdateRegistrationStatus(reg, 'cancelled')}
                                className="inline-flex items-center px-2 py-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 transition-colors whitespace-nowrap"
                              >
                                Cancel
                              </button>
                            )}
                          </>
                        ) : reg.status === 'attended' ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-blue-700 inline-flex items-center gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Attended</span>
                            </span>
                            {onUpdateRegistrationStatus && (
                              <button
                                type="button"
                                onClick={() => onUpdateRegistrationStatus(reg, 'registered')}
                                className="text-[11px] text-slate-500 hover:text-slate-800 underline"
                              >
                                Revert
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs text-red-600">Cancelled</span>
                            {onUpdateRegistrationStatus && (
                              <button
                                type="button"
                                onClick={() => onUpdateRegistrationStatus(reg, 'registered')}
                                className="text-[11px] text-blue-600 hover:text-blue-800 underline"
                              >
                                Reactivate
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
