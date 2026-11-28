import React, { useState, useMemo } from 'react';
import {
  RefreshCw,
  ShieldCheck,
  Users,
  Calendar,
  CheckCircle2,
  XCircle,
  Trash2,
  AlertCircle,
  Eye,
  Clock,
  UserCheck,
  UserX,
  Search,
  ChevronDown,
  Settings,
  BarChart3,
} from 'lucide-react';
import {
  CollegeEvent,
  EventRegistration,
  ModerationStatus,
  UserProfile,
  UserRole,
  HomepageSectionVisibility,
  DEFAULT_SECTION_VISIBILITY,
} from '../types';
import { UserAvatar } from './ProfilePhotoControl';

// ─── Props ────────────────────────────────────────────────────────────────────
interface AdminPanelProps {
  currentUser?: UserProfile | null;
  events: CollegeEvent[];
  users: UserProfile[];
  registrations: EventRegistration[];
  sectionVisibility?: HomepageSectionVisibility;
  onUpdateSectionVisibility?: (v: HomepageSectionVisibility) => Promise<void> | void;
  onModerateEvent: (eventId: string, status: ModerationStatus) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onChangeUserRole: (uid: string, role: UserRole) => Promise<void>;
  onVerifyOrganizer: (uid: string, verified: boolean) => Promise<void>;
  onMarkAttendance?: (registration: EventRegistration) => Promise<void>;
  onUpdateRegistrationStatus?: (
    registration: EventRegistration,
    status: 'registered' | 'attended' | 'cancelled',
    paymentStatus?: 'paid' | 'free'
  ) => Promise<void>;
  onUpdateUserProfile?: (uid: string, updates: Partial<UserProfile>) => Promise<void>;
  onDeleteUser?: (uid: string) => Promise<void>;
  onCreateStudent?: (studentData: Partial<UserProfile> & { password?: string }) => Promise<void>;
  onScrapeEvents?: () => Promise<
    | {
        totalFetched: number;
        addedCount: number;
        updatedCount: number;
        sources?: Array<{ name: string; status: string; fetchedCount: number }>;
      }
    | void
  >;
  onOpenOrganizerConsole?: () => void;
}

type AdminTab = 'overview' | 'events' | 'users' | 'registrations' | 'settings';

const MODERATION_BADGE: Record<string, string> = {
  pending:  'bg-yellow-100 text-yellow-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
};

const ROLE_COLORS: Record<string, string> = {
  admin:     'bg-purple-100 text-purple-800',
  organizer: 'bg-blue-100 text-blue-800',
  student:   'bg-slate-100 text-slate-700',
};

// ─── Component ────────────────────────────────────────────────────────────────
export const AdminPanel: React.FC<AdminPanelProps> = ({
  currentUser,
  events,
  users,
  registrations,
  sectionVisibility,
  onUpdateSectionVisibility,
  onModerateEvent,
  onDeleteEvent,
  onChangeUserRole,
  onVerifyOrganizer,
  onUpdateRegistrationStatus,
  onDeleteUser,
  onScrapeEvents,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [isScraping, setIsScraping] = useState(false);
  const [scrapeStatus, setScrapeStatus] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [eventSearch, setEventSearch] = useState('');
  const [moderatingId, setModeratingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [vis, setVis] = useState<HomepageSectionVisibility>(
    sectionVisibility ?? DEFAULT_SECTION_VISIBILITY
  );

  // ── Derived stats ──────────────────────────────────────────────────────────
  const stats = useMemo(() => ({
    totalEvents:    events.length,
    pending:        events.filter(e => e.moderationStatus === 'pending').length,
    approved:       events.filter(e => e.moderationStatus === 'approved').length,
    rejected:       events.filter(e => e.moderationStatus === 'rejected').length,
    totalUsers:     users.length,
    students:       users.filter(u => u.role === 'student').length,
    organizers:     users.filter(u => u.role === 'organizer').length,
    admins:         users.filter(u => u.role === 'admin').length,
    totalRegs:      registrations.length,
    attended:       registrations.filter(r => r.status === 'attended').length,
  }), [events, users, registrations]);

  const filteredEvents = useMemo(() =>
    events.filter(e =>
      e.title.toLowerCase().includes(eventSearch.toLowerCase()) ||
      e.college?.toLowerCase().includes(eventSearch.toLowerCase())
    ), [events, eventSearch]);

  const filteredUsers = useMemo(() =>
    users.filter(u =>
      u.displayName.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.email?.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.college?.toLowerCase().includes(userSearch.toLowerCase())
    ), [users, userSearch]);

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleScrape = async () => {
    if (!onScrapeEvents) return;
    setIsScraping(true);
    setScrapeStatus('Fetching events from college websites...');
    try {
      const result = await onScrapeEvents();
      if (result) {
        setScrapeStatus(
          `✅ Done — fetched ${result.totalFetched} events (${result.addedCount} new, ${result.updatedCount} updated)`
        );
      } else {
        setScrapeStatus('✅ Scrape complete.');
      }
    } catch (err) {
      setScrapeStatus(`❌ ${err instanceof Error ? err.message : 'Failed to fetch events'}`);
    } finally {
      setIsScraping(false);
    }
  };

  const handleModerate = async (eventId: string, status: ModerationStatus) => {
    setModeratingId(eventId);
    try { await onModerateEvent(eventId, status); } finally { setModeratingId(null); }
  };

  const handleDelete = async (eventId: string) => {
    if (!confirm('Delete this event? This cannot be undone.')) return;
    setDeletingId(eventId);
    try { await onDeleteEvent(eventId); } finally { setDeletingId(null); }
  };

  const handleVisToggle = async (key: keyof HomepageSectionVisibility) => {
    const updated = { ...vis, [key]: !vis[key] };
    setVis(updated);
    await onUpdateSectionVisibility?.(updated);
  };

  // ── Tab nav ───────────────────────────────────────────────────────────────
  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview',      label: 'Overview',       icon: <BarChart3 size={15} /> },
    { id: 'events',        label: 'Events',         icon: <Calendar size={15} /> },
    { id: 'users',         label: 'Users',          icon: <Users size={15} /> },
    { id: 'registrations', label: 'Registrations',  icon: <CheckCircle2 size={15} /> },
    { id: 'settings',      label: 'Settings',       icon: <Settings size={15} /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* ── Header ── */}
      <div className="bg-white border-b border-slate-200 px-6 py-5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-6 w-6 text-indigo-600" />
            <div>
              <h1 className="text-xl font-bold text-slate-900">Admin Console</h1>
              <p className="text-xs text-slate-500">Platform Administrator · {currentUser?.displayName}</p>
            </div>
          </div>

          {/* Scraper button always visible in header */}
          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              disabled={isScraping}
              onClick={handleScrape}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm disabled:opacity-60 transition-colors"
            >
              <RefreshCw size={15} className={isScraping ? 'animate-spin' : ''} />
              {isScraping ? 'Fetching…' : 'Fetch Events from Websites'}
            </button>
            {scrapeStatus && (
              <p className="text-xs text-slate-600 max-w-xs text-right">{scrapeStatus}</p>
            )}
          </div>
        </div>

        {/* Tab nav */}
        <div className="max-w-7xl mx-auto mt-4 flex gap-1 overflow-x-auto">
          {tabs.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium rounded-md whitespace-nowrap transition-colors ${
                activeTab === t.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 pt-6 space-y-6">

        {/* ══════════════════════════════════════════════════════════════════
            TAB: OVERVIEW
           ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Total Events', value: stats.totalEvents, color: 'text-indigo-600' },
                { label: 'Pending Review', value: stats.pending, color: 'text-yellow-600' },
                { label: 'Total Users', value: stats.totalUsers, color: 'text-blue-600' },
                { label: 'Registrations', value: stats.totalRegs, color: 'text-green-600' },
              ].map(s => (
                <div key={s.label} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">{s.label}</p>
                  <p className={`text-3xl font-bold mt-1 ${s.color}`}>{s.value}</p>
                </div>
              ))}
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {/* Event breakdown */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <h3 className="font-semibold text-slate-800 mb-3 flex items-center gap-2">
                  <Calendar size={16} className="text-indigo-500" /> Event Breakdown
                </h3>
                {[
                  { label: 'Approved', value: stats.approved, color: 'bg-green-500' },
                  { label: 'Pending',  value: stats.pending,  color: 'bg-yellow-400' },
                  { label: 'Rejected', value: stats.rejected, color: 'bg-red-400' },
                ].map(item => (
                  <div key={item.label} className="flex items-center gap-3 mb-2">
                    <div className={`w-2.5 h-2.5 rounded-full ${item.color}`} />
                    <span className="text-sm text-slate-600 w-20">{item.label}</span>
                    <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-2 rounded-full ${item.color}`}
                        style={{ width: `${stats.totalEvents > 0 ? (item.value / stats.totalEvents) * 100 : 0}%` }}
                      />
                    </div>
                    <span className="text-sm font-semibold text-slate-700 w-6 text-right">{item.value}</span>
                  </div>
                ))}
              </div>

              {/* User breakdown */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <h3 className="font-semibold text-slate-800 mb-3 flex items-center gap-2">
                  <Users size={16} className="text-blue-500" /> User Breakdown
                </h3>
                {[
                  { label: 'Students',   value: stats.students,   color: 'bg-blue-400' },
                  { label: 'Organizers', value: stats.organizers, color: 'bg-purple-400' },
                  { label: 'Admins',     value: stats.admins,     color: 'bg-slate-500' },
                ].map(item => (
                  <div key={item.label} className="flex items-center gap-3 mb-2">
                    <div className={`w-2.5 h-2.5 rounded-full ${item.color}`} />
                    <span className="text-sm text-slate-600 w-20">{item.label}</span>
                    <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-2 rounded-full ${item.color}`}
                        style={{ width: `${stats.totalUsers > 0 ? (item.value / stats.totalUsers) * 100 : 0}%` }}
                      />
                    </div>
                    <span className="text-sm font-semibold text-slate-700 w-6 text-right">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Pending events quick list */}
            {stats.pending > 0 && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-5 shadow-sm">
                <h3 className="font-semibold text-yellow-800 mb-3 flex items-center gap-2">
                  <AlertCircle size={16} /> {stats.pending} Event(s) Awaiting Approval
                </h3>
                <div className="space-y-2">
                  {events
                    .filter(e => e.moderationStatus === 'pending')
                    .slice(0, 5)
                    .map(e => (
                      <div key={e.eventId} className="flex items-center justify-between bg-white rounded-lg px-4 py-2.5 border border-yellow-100">
                        <span className="text-sm font-medium text-slate-800 truncate">{e.title}</span>
                        <div className="flex gap-2 ml-4 shrink-0">
                          <button
                            type="button"
                            disabled={moderatingId === e.eventId}
                            onClick={() => handleModerate(e.eventId, 'approved')}
                            className="px-3 py-1 text-xs font-semibold bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={moderatingId === e.eventId}
                            onClick={() => handleModerate(e.eventId, 'rejected')}
                            className="px-3 py-1 text-xs font-semibold bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB: EVENTS MODERATION
           ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'events' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">All Events ({events.length})</h2>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={eventSearch}
                  onChange={e => setEventSearch(e.target.value)}
                  placeholder="Search events…"
                  className="pl-8 pr-4 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-300"
                />
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      {['Title', 'College', 'Category', 'Date', 'Status', 'Actions'].map(h => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEvents.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">No events found.</td>
                      </tr>
                    ) : (
                      filteredEvents.map(evt => (
                        <tr key={evt.eventId} className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-3 font-medium text-slate-800 max-w-[200px] truncate">{evt.title}</td>
                          <td className="px-4 py-3 text-slate-600 max-w-[140px] truncate">{evt.college || '—'}</td>
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{evt.category}</td>
                          <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{evt.date}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${MODERATION_BADGE[evt.moderationStatus] ?? 'bg-slate-100 text-slate-600'}`}>
                              {evt.moderationStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              {evt.moderationStatus !== 'approved' && (
                                <button
                                  type="button"
                                  disabled={moderatingId === evt.eventId}
                                  onClick={() => handleModerate(evt.eventId, 'approved')}
                                  title="Approve"
                                  className="p-1.5 rounded text-green-600 hover:bg-green-50 disabled:opacity-40"
                                >
                                  <CheckCircle2 size={16} />
                                </button>
                              )}
                              {evt.moderationStatus !== 'rejected' && (
                                <button
                                  type="button"
                                  disabled={moderatingId === evt.eventId}
                                  onClick={() => handleModerate(evt.eventId, 'rejected')}
                                  title="Reject"
                                  className="p-1.5 rounded text-yellow-600 hover:bg-yellow-50 disabled:opacity-40"
                                >
                                  <XCircle size={16} />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={deletingId === evt.eventId}
                                onClick={() => handleDelete(evt.eventId)}
                                title="Delete"
                                className="p-1.5 rounded text-red-600 hover:bg-red-50 disabled:opacity-40"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB: USERS
           ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">All Users ({users.length})</h2>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={e => setUserSearch(e.target.value)}
                  placeholder="Search users…"
                  className="pl-8 pr-4 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-300"
                />
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      {['User', 'Email', 'College', 'Role', 'Actions'].map(h => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-400">No users found.</td>
                      </tr>
                    ) : (
                      filteredUsers.map(u => (
                        <tr key={u.uid} className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <UserAvatar displayName={u.displayName} photoUrl={u.photoUrl} size="sm" />
                              <span className="font-medium text-slate-800 truncate max-w-[140px]">{u.displayName}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-500 max-w-[180px] truncate">{u.email || '—'}</td>
                          <td className="px-4 py-3 text-slate-600 max-w-[140px] truncate">{u.college || '—'}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${ROLE_COLORS[u.role] ?? 'bg-slate-100 text-slate-600'}`}>
                              {u.role}
                            </span>
                            {u.role === 'organizer' && (
                              <span className={`ml-1 inline-flex items-center px-1.5 py-0.5 rounded-full text-xs font-semibold ${u.organizerVerified ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                                {u.organizerVerified ? '✓ Verified' : 'Unverified'}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              {/* Role selector */}
                              <select
                                value={u.role}
                                onChange={e => onChangeUserRole(u.uid, e.target.value as UserRole)}
                                className="text-xs border border-slate-300 rounded px-1.5 py-1 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-300"
                              >
                                <option value="student">Student</option>
                                <option value="organizer">Organizer</option>
                                <option value="admin">Admin</option>
                              </select>

                              {/* Verify/Unverify organizer */}
                              {u.role === 'organizer' && (
                                <button
                                  type="button"
                                  onClick={() => onVerifyOrganizer(u.uid, !u.organizerVerified)}
                                  title={u.organizerVerified ? 'Unverify' : 'Verify organizer'}
                                  className={`p-1.5 rounded transition-colors ${u.organizerVerified ? 'text-orange-500 hover:bg-orange-50' : 'text-green-600 hover:bg-green-50'}`}
                                >
                                  {u.organizerVerified ? <UserX size={15} /> : <UserCheck size={15} />}
                                </button>
                              )}

                              {/* Delete user */}
                              {onDeleteUser && u.uid !== currentUser?.uid && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!confirm(`Delete user "${u.displayName}"? This cannot be undone.`)) return;
                                    await onDeleteUser!(u.uid);
                                  }}
                                  title="Delete user"
                                  className="p-1.5 rounded text-red-500 hover:bg-red-50 transition-colors"
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB: REGISTRATIONS
           ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'registrations' && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">All Registrations ({registrations.length})</h2>
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      {['Student', 'Event', 'Registered On', 'Status', 'Payment', 'Actions'].map(h => (
                        <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {registrations.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">No registrations yet.</td>
                      </tr>
                    ) : (
                      registrations.map(reg => {
                        const evt = events.find(e => e.eventId === reg.eventId);
                        const user = users.find(u => u.uid === reg.userId);
                        return (
                          <tr key={reg.registrationId} className="hover:bg-slate-50 transition-colors">
                            <td className="px-4 py-3 font-medium text-slate-800 max-w-[160px] truncate">
                              {user?.displayName ?? reg.userId}
                            </td>
                            <td className="px-4 py-3 text-slate-600 max-w-[180px] truncate">
                              {evt?.title ?? reg.eventId}
                            </td>
                            <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                              {reg.registeredAt ? new Date(reg.registeredAt as string | number).toLocaleDateString() : '—'}
                            </td>
                            <td className="px-4 py-3">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                                reg.status === 'attended' ? 'bg-green-100 text-green-700' :
                                reg.status === 'cancelled' ? 'bg-red-100 text-red-700' :
                                'bg-blue-100 text-blue-700'
                              }`}>
                                {reg.status}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                                reg.paymentStatus === 'paid' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'
                              }`}>
                                {reg.paymentStatus ?? 'free'}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              {reg.status !== 'attended' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateRegistrationStatus?.(reg, 'attended', reg.paymentStatus ?? 'free')
                                  }
                                  className="px-2.5 py-1 text-xs font-semibold bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors"
                                >
                                  Mark Attended
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            TAB: SETTINGS
           ══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-slate-900">Homepage Section Visibility</h2>
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-100">
              {(Object.keys(vis) as (keyof HomepageSectionVisibility)[]).map(key => (
                <div key={key} className="flex items-center justify-between px-6 py-4">
                  <div>
                    <p className="text-sm font-medium text-slate-800 capitalize">
                      {key.replace(/([A-Z])/g, ' $1').trim()}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {vis[key] ? 'Visible to all visitors' : 'Hidden from homepage'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleVisToggle(key)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      vis[key] ? 'bg-indigo-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform ${
                        vis[key] ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
              <h3 className="font-semibold text-slate-800 mb-1">Web Scraper</h3>
              <p className="text-sm text-slate-500 mb-4">
                Manually trigger a full scrape of all college event websites. The scraper also runs automatically every 6 hours.
              </p>
              <button
                type="button"
                disabled={isScraping}
                onClick={handleScrape}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm disabled:opacity-60 transition-colors"
              >
                <RefreshCw size={15} className={isScraping ? 'animate-spin' : ''} />
                {isScraping ? 'Fetching…' : 'Fetch Events from Websites'}
              </button>
              {scrapeStatus && (
                <p className="mt-3 text-sm text-slate-700 bg-slate-50 rounded-lg px-4 py-2.5 border border-slate-200">
                  {scrapeStatus}
                </p>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
