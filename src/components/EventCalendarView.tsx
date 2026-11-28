import React, { useState, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Calendar as CalendarIcon,
  MapPin,
} from 'lucide-react';
import {
  CollegeEvent,
  EventRegistration,
  RecommendationItem,
  UserProfile,
} from '../types';
import { EventMedia } from './EventMedia';

export type CalendarDisplayMode = 'grid' | 'list';

interface EventCalendarViewProps {
  events: CollegeEvent[];
  activeStudent: UserProfile;
  registrations: EventRegistration[];
  recommendationByEventId: Map<string, RecommendationItem>;
  displayMode: CalendarDisplayMode;
  onDisplayModeChange: (mode: CalendarDisplayMode) => void;
  onInspectEvent: (event: CollegeEvent) => void;
  onRegisterForEvent: (event: CollegeEvent) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function parseIsoDate(dateStr: string): { year: number; month: number; day: number } | null {
  const parts = dateStr.split('-').map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return { year: parts[0], month: parts[1] - 1, day: parts[2] };
}

function formatReadableDate(dateStr: string): string {
  const parsed = parseIsoDate(dateStr);
  if (!parsed) return dateStr;
  const dt = new Date(parsed.year, parsed.month, parsed.day);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const EventCalendarView: React.FC<EventCalendarViewProps> = ({
  events,
  activeStudent,
  registrations,
  recommendationByEventId,
  displayMode,
  onDisplayModeChange,
  onInspectEvent,
  onRegisterForEvent,
}) => {
  // Determine initial month from earliest upcoming event (defaults to November 2026)
  const initialYearMonth = useMemo(() => {
    const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));
    if (sorted.length > 0) {
      const parsed = parseIsoDate(sorted[0].date);
      if (parsed) return { year: parsed.year, month: parsed.month };
    }
    return { year: 2026, month: 10 }; // November 2026 (0-indexed month 10)
  }, [events]);

  const [currentYear, setCurrentYear] = useState<number>(initialYearMonth.year);
  const [currentMonth, setCurrentMonth] = useState<number>(initialYearMonth.month);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  // Group all filtered events by their YYYY-MM-DD date string
  const eventsByDate = useMemo(() => {
    const map = new Map<string, CollegeEvent[]>();
    const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));
    for (const evt of sorted) {
      const existing = map.get(evt.date) || [];
      existing.push(evt);
      map.set(evt.date, existing);
    }
    return map;
  }, [events]);

  // Also track deadlines by YYYY-MM-DD for visual calendar markers
  const deadlinesByDate = useMemo(() => {
    const map = new Map<string, CollegeEvent[]>();
    for (const evt of events) {
      const existing = map.get(evt.deadline) || [];
      existing.push(evt);
      map.set(evt.deadline, existing);
    }
    return map;
  }, [events]);

  // Distinct months that have events for quick jumping
  const activeMonths = useMemo(() => {
    const seen = new Set<string>();
    const list: { year: number; month: number; label: string; count: number }[] = [];
    const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));

    for (const evt of sorted) {
      const parsed = parseIsoDate(evt.date);
      if (!parsed) continue;
      const key = `${parsed.year}-${parsed.month}`;
      if (!seen.has(key)) {
        seen.add(key);
        const count = sorted.filter((e) => {
          const p = parseIsoDate(e.date);
          return p && p.year === parsed.year && p.month === parsed.month;
        }).length;
        list.push({
          year: parsed.year,
          month: parsed.month,
          label: `${MONTH_NAMES[parsed.month].slice(0, 3)} ${parsed.year}`,
          count,
        });
      }
    }
    return list;
  }, [events]);

  const handlePrevMonth = () => {
    setSelectedDateKey(null);
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    setSelectedDateKey(null);
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  // Build calendar cells for currentYear & currentMonth (Monday-first grid)
  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(currentYear, currentMonth, 1);
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

    // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const startOffset = (firstDayOfMonth.getDay() + 6) % 7;

    const cells: {
      dayNumber: number | null;
      dateKey: string | null;
      dayEvents: CollegeEvent[];
      dayDeadlines: CollegeEvent[];
    }[] = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ dayNumber: null, dateKey: null, dayEvents: [], dayDeadlines: [] });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(currentMonth + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const dateKey = `${currentYear}-${mm}-${dd}`;
      cells.push({
        dayNumber: d,
        dateKey,
        dayEvents: eventsByDate.get(dateKey) || [],
        dayDeadlines: deadlinesByDate.get(dateKey) || [],
      });
    }

    while (cells.length % 7 !== 0) {
      cells.push({ dayNumber: null, dateKey: null, dayEvents: [], dayDeadlines: [] });
    }

    return cells;
  }, [currentYear, currentMonth, eventsByDate, deadlinesByDate]);

  // Events in currently selected month or selected date
  const currentMonthEvents = useMemo(() => {
    return events
      .filter((evt) => {
        const parsed = parseIsoDate(evt.date);
        return parsed && parsed.year === currentYear && parsed.month === currentMonth;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [events, currentYear, currentMonth]);

  const highlightedDateEvents = useMemo(() => {
    if (!selectedDateKey) return currentMonthEvents;
    return events.filter(
      (evt) => evt.date === selectedDateKey || evt.deadline === selectedDateKey
    );
  }, [events, selectedDateKey, currentMonthEvents]);

  return (
    <div className="space-y-6">
      {/* Visual Calendar Control Bar: Month Navigation + View Mode Toggle (Grid vs List) */}
      <div className="border border-slate-200 bg-white rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        {/* Left: Month Navigator & Quick Month Jump */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 border border-slate-300 rounded-lg p-1 bg-slate-50">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous Month"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded-md transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 text-sm font-bold font-mono tabular-nums text-slate-900 min-w-[140px] text-center whitespace-nowrap">
              {MONTH_NAMES[currentMonth]} {currentYear}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next Month"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded-md transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Active Month Jump Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {activeMonths.map((m) => {
              const isCurrent = m.year === currentYear && m.month === currentMonth;
              return (
                <button
                  key={`${m.year}-${m.month}`}
                  type="button"
                  onClick={() => {
                    setCurrentYear(m.year);
                    setCurrentMonth(m.month);
                    setSelectedDateKey(null);
                  }}
                  className={`px-2.5 py-1.5 text-xs font-mono tabular-nums font-medium rounded-md border transition-colors whitespace-nowrap ${
                    isCurrent
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {m.label} ({m.count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Segmented Toggle between Grid View and List View */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-500">View Layout:</span>
          <div
            role="group"
            aria-label="Toggle between Grid and List view"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200"
          >
            <button
              type="button"
              onClick={() => onDisplayModeChange('grid')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                displayMode === 'grid'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Grid View</span>
            </button>
            <button
              type="button"
              onClick={() => onDisplayModeChange('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                displayMode === 'list'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>List View</span>
            </button>
          </div>
        </div>
      </div>

      {/* =====================================================================
          MODE A: VISUAL CALENDAR GRID + EVENT CARD GRID
         ===================================================================== */}
      {displayMode === 'grid' && (
        <div className="space-y-8">
          {/* Interactive Monthly Calendar Matrix */}
          <div className="border border-slate-200 bg-white rounded-lg overflow-hidden">
            <div className="px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <CalendarIcon className="h-4 w-4 text-slate-600" />
                <span>
                  {MONTH_NAMES[currentMonth]} {currentYear} — Visual Event & Deadline Schedule
                </span>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-500">
                <span>Solid Row: Scheduled Event Date</span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700">Amber Row: Registration Deadline</span>
                {selectedDateKey && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setSelectedDateKey(null)}
                      className="font-semibold text-blue-600 hover:text-blue-800"
                    >
                      Clear Date Selection ({selectedDateKey})
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Weekday Header Row */}
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/60 text-xs font-semibold text-slate-500">
              {WEEKDAYS.map((day) => (
                <div key={day} className="py-2.5 px-3 border-r last:border-r-0 border-slate-200">
                  {day}
                </div>
              ))}
            </div>

            {/* Calendar Day Cells */}
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
              {calendarCells.map((cell, idx) => {
                if (cell.dayNumber === null || !cell.dateKey) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[108px] bg-slate-50/40 p-2"
                    />
                  );
                }

                const isSelected = selectedDateKey === cell.dateKey;
                const hasActivity =
                  cell.dayEvents.length > 0 || cell.dayDeadlines.length > 0;

                return (
                  <div
                    key={cell.dateKey}
                    onClick={() => {
                      if (hasActivity) {
                        setSelectedDateKey((prev) =>
                          prev === cell.dateKey ? null : cell.dateKey
                        );
                      }
                    }}
                    className={`min-h-[108px] p-2.5 transition-colors flex flex-col justify-between ${
                      hasActivity ? 'cursor-pointer hover:bg-slate-50' : 'bg-white'
                    } ${isSelected ? 'bg-blue-50/50 ring-2 ring-inset ring-blue-600' : ''}`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-mono tabular-nums ${
                          hasActivity
                            ? 'font-bold text-slate-900'
                            : 'font-normal text-slate-400'
                        }`}
                      >
                        {String(cell.dayNumber).padStart(2, '0')}
                      </span>
                      {cell.dayEvents.length > 0 && (
                        <span className="text-[11px] font-mono tabular-nums font-semibold text-blue-700">
                          {cell.dayEvents.length} {cell.dayEvents.length === 1 ? 'evt' : 'evts'}
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 space-y-1">
                      {cell.dayEvents.map((evt) => (
                        <button
                          key={`evt-${evt.eventId}`}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectEvent(evt);
                          }}
                          title={`${evt.title} (${evt.college})`}
                          className="w-full text-left px-1.5 py-1 rounded bg-slate-900 text-white text-[11px] font-medium truncate hover:bg-blue-700 transition-colors block"
                        >
                          {evt.title}
                        </button>
                      ))}

                      {cell.dayDeadlines.map((evt) => (
                        <button
                          key={`dl-${evt.eventId}`}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectEvent(evt);
                          }}
                          title={`Registration Deadline: ${evt.title}`}
                          className="w-full text-left px-1.5 py-0.5 rounded border-l-2 border-amber-600 bg-amber-50 text-amber-900 text-[10px] font-mono truncate hover:bg-amber-100 transition-colors block"
                        >
                          Due: {evt.title}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Event Cards Grid below Visual Calendar */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {selectedDateKey
                  ? `Profile-Matched Events on ${formatReadableDate(selectedDateKey)}`
                  : `Profile-Matched Events for ${activeStudent.displayName} (${events.length})`}
              </h2>
              {selectedDateKey && (
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(null)}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800"
                >
                  Show All {events.length} Profile-Matched Events
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {(selectedDateKey ? highlightedDateEvents : events).map((evt) => {
                const recItem = recommendationByEventId.get(evt.eventId);
                const isReg = registrations.some(
                  (r) =>
                    r.userId === activeStudent.uid &&
                    r.eventId === evt.eventId &&
                    r.status === 'registered'
                );

                return (
                  <article
                    key={evt.eventId}
                    className="group border border-slate-200 bg-white rounded-lg overflow-hidden flex flex-col justify-between hover:border-slate-300 transition-colors"
                  >
                    <div>
                      <EventMedia
                        category={evt.category}
                        imageKey={evt.imageKey}
                        bannerUrl={evt.bannerUrl}
                        title={evt.title}
                      />
                      <div className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span className="font-semibold text-slate-800">{evt.college}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{evt.date}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {evt.registrationFee === 0 ? 'Free' : `₹${evt.registrationFee}`}
                          </span>
                        </div>

                        <h3 className="text-base font-bold text-slate-900 leading-snug">
                          <button
                            type="button"
                            onClick={() => onInspectEvent(evt)}
                            className="text-left hover:text-blue-600 transition-colors"
                          >
                            {evt.title}
                          </button>
                        </h3>

                        <p className="text-xs text-slate-600 line-clamp-2">
                          {evt.description}
                        </p>

                        <div className="text-xs text-slate-500 pt-1">
                          <span className="font-medium text-slate-700">Skills: </span>
                          <span>{evt.tags.slice(0, 4).join(' · ')}</span>
                        </div>
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-2 space-y-3 border-t border-slate-100">
                      {recItem && (
                        <div className="text-xs text-slate-600 border-l-2 border-slate-400 pl-2.5 py-0.5">
                          {recItem.primaryReason}
                        </div>
                      )}

                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono tabular-nums text-slate-500">
                          Deadline: {evt.deadline}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onInspectEvent(evt)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              isReg ? onInspectEvent(evt) : onRegisterForEvent(evt)
                            }
                            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all whitespace-nowrap font-['Outfit'] ${
                              isReg
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-[#0f172a] text-white hover:bg-amber-500 hover:text-slate-950 shadow-xs'
                            }`}
                          >
                            {isReg ? 'Registered' : 'Register Now'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODE B: CHRONOLOGICAL DATE-BY-DATE LIST VIEW
         ===================================================================== */}
      {displayMode === 'list' && (
        <div className="border border-slate-200 bg-white rounded-lg overflow-hidden divide-y divide-slate-200">
          {Array.from(eventsByDate.entries()).map(([dateStr, dateEvents]) => (
            <div key={dateStr} className="p-6 space-y-4">
              {/* Date Group Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                    {dateStr}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="text-xs font-medium text-slate-600">
                    {formatReadableDate(dateStr)}
                  </span>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {dateEvents.length} {dateEvents.length === 1 ? 'event' : 'events'} scheduled
                </span>
              </div>

              {/* Events on this Date */}
              <div className="space-y-4">
                {dateEvents.map((evt) => {
                  const recItem = recommendationByEventId.get(evt.eventId);
                  const isReg = registrations.some(
                    (r) =>
                      r.userId === activeStudent.uid &&
                      r.eventId === evt.eventId &&
                      r.status === 'registered'
                  );

                  return (
                    <div
                      key={evt.eventId}
                      className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-lg border border-slate-200 p-4 hover:border-slate-300 transition-colors"
                    >
                      <div className="space-y-2 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-slate-800">{evt.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{evt.college}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-slate-400" />
                            <span>{evt.venue}</span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-amber-700">
                            Reg Deadline: {evt.deadline}
                          </span>
                        </div>

                        <h3 className="text-base font-bold text-slate-900">
                          <button
                            type="button"
                            onClick={() => onInspectEvent(evt)}
                            className="text-left hover:text-blue-600 transition-colors"
                          >
                            {evt.title}
                          </button>
                        </h3>

                        <p className="text-xs text-slate-600 line-clamp-2">
                          {evt.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 pt-0.5">
                          <span>
                            <strong className="font-medium text-slate-700">Skills:</strong>{' '}
                            {evt.tags.join(' · ')}
                          </span>
                          {recItem && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-blue-700">
                                {recItem.primaryReason} (
                                {(recItem.score.finalScore * 100).toFixed(0)}% Match)
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex lg:flex-col items-center lg:items-end justify-between gap-3 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                        <div className="text-left lg:text-right font-mono tabular-nums text-xs">
                          <div className="font-semibold text-slate-900">
                            {evt.registrationFee === 0 ? 'Free Entry' : `₹${evt.registrationFee}`}
                          </div>
                          <div className="text-slate-500">
                            {evt.registeredCount} registered · Min CGPA {evt.cgpaMin.toFixed(1)}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onInspectEvent(evt)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                          >
                            View Details
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              isReg ? onInspectEvent(evt) : onRegisterForEvent(evt)
                            }
                            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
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
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
