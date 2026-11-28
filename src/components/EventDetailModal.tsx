import React from 'react';
import RankBertBreakdown from './RankBertBreakdown';
import { X, Calendar, MapPin, CheckCircle2, AlertTriangle, ArrowUpRight, QrCode } from 'lucide-react';
import {
  CollegeEvent,
  EventRegistration,
  RecommendationItem,
  UserProfile,
} from '../types';
import { EventMedia } from './EventMedia';

interface EventDetailModalProps {
  event: CollegeEvent | null;
  recommendation?: RecommendationItem;
  studentProfile: UserProfile;
  existingRegistration?: EventRegistration;
  isRegistering: boolean;
  onClose: () => void;
  onRegister: (event: CollegeEvent) => void;
  onCancelRegistration: (registration: EventRegistration, event: CollegeEvent) => void;
  onFeedbackHelpful: (event: CollegeEvent) => void;
}

export const EventDetailModal: React.FC<EventDetailModalProps> = ({
  event,
  recommendation,
  studentProfile,
  existingRegistration,
  isRegistering,
  onClose,
  onRegister,
  onCancelRegistration,
  onFeedbackHelpful,
}) => {
  if (!event) return null;

  // Check student eligibility
  const branchLower = studentProfile.branch.toLowerCase();
  const branchOk = event.eligibilityBranches.some((b) => {
    const bl = b.toLowerCase();
    return bl === 'all branches' || bl === branchLower || branchLower.includes(bl) || bl.includes(branchLower);
  });
  const yearOk =
    event.eligibilityYears.length === 0 || event.eligibilityYears.includes(studentProfile.year);
  const cgpaOk = studentProfile.cgpa >= event.cgpaMin;
  const isEligible = branchOk && yearOk && cgpaOk;

  const isRegistered = existingRegistration && existingRegistration.status === 'registered';
  const isAttended = existingRegistration && existingRegistration.status === 'attended';
  const isCancelled = existingRegistration && existingRegistration.status === 'cancelled';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-detail-title"
    >
      <div className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Top Media Header */}
        <div className="relative">
          <EventMedia
            category={event.category}
            imageKey={event.imageKey}
            bannerUrl={event.bannerUrl}
            title={event.title}
            className="h-56 w-full"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close event details"
            className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900/80 text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {/* Metadata kicker (Zero-Pill discipline: clean unboxed text with separators) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-800">{event.category}</span>
              <span aria-hidden="true">·</span>
              <span>{event.college}</span>
              <span aria-hidden="true">·</span>
              <span>Organized by {event.organizerName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {event.registeredCount} students registered
              </span>
            </div>

            <h2
              id="event-detail-title"
              className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-['Outfit']"
              style={{ textWrap: 'balance' }}
            >
              {event.title}
            </h2>
          </div>

          {/* Explainable Recommendation Callout if available */}
          {recommendation && (
            <div className="border-l-2 border-blue-600 bg-slate-50 pl-4 pr-4 py-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">
                  {recommendation.primaryReason}
                </p>
                <div className="text-xs font-mono tabular-nums text-slate-600">
                  RankBERT Match: {(recommendation.score.finalScore * 100).toFixed(0)}%
                </div>
              </div>
              {recommendation.secondaryReasons.length > 0 && (
                <p className="text-xs text-slate-600">
                  Additional signals: {recommendation.secondaryReasons.join(' · ')}
                </p>
              )}
              <RankBertBreakdown score={recommendation.score} />
              <div className="pt-1 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Matched Skills:{' '}
                  {recommendation.score.matchedSkills.length > 0
                    ? recommendation.score.matchedSkills.join(', ')
                    : 'General branch alignment'}
                </span>
                <button
                  type="button"
                  onClick={() => onFeedbackHelpful(event)}
                  className="text-xs font-medium text-blue-600 hover:text-blue-800 transition-colors whitespace-nowrap"
                >
                  Mark Recommendation Relevant
                </button>
              </div>
            </div>
          )}

          {/* Key Schedule & Fee Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-y border-slate-200 py-4">
            <div>
              <div className="text-xs text-slate-500">Event Date</div>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-mono tabular-nums font-medium text-slate-900">
                <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>{event.date}</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Registration Deadline</div>
              <div className="mt-1 text-sm font-mono tabular-nums font-medium text-amber-700">
                {event.deadline}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Registration Fee &amp; QR</div>
              <div className="mt-1 text-sm font-mono tabular-nums font-semibold text-slate-900">
                {event.registrationFee === 0 ? 'Free Entry' : `₹${event.registrationFee}`}
              </div>
              {event.upiId ? (
                <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-mono text-blue-700 bg-blue-50 px-1 rounded">
                  <QrCode className="h-3 w-3" />
                  <span>UPI: {event.upiId}</span>
                </div>
              ) : (
                event.registrationFee > 0 && (
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    UPI QR enabled
                  </div>
                )
              )}
            </div>
            <div>
              <div className="text-xs text-slate-500">Minimum CGPA</div>
              <div className="mt-1 text-sm font-mono tabular-nums font-medium text-slate-900">
                {event.cgpaMin.toFixed(1)} / 10.0
              </div>
            </div>
          </div>

          {/* Venue & Description */}
          <div className="space-y-4">
            <div className="flex items-start gap-2 text-sm text-slate-700">
              <MapPin className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <span className="font-medium text-slate-900">Venue: </span>
                <span>{event.venue} ({event.college})</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-slate-900">Overview & Technical Scope</h3>
              <p className="text-sm leading-relaxed text-slate-600">{event.description}</p>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-slate-900">Rules & Submission Format</h3>
              <p className="text-sm leading-relaxed text-slate-600">{event.rules}</p>
            </div>
          </div>

          {/* Eligibility Check Matrix against Active Student Profile */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Eligibility Verification ({studentProfile.displayName})
              </h3>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  isEligible ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {isEligible ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Eligible to Register</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-4 w-4" />
                    <span>Eligibility Criteria Mismatch</span>
                  </>
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-600">
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-slate-400">Eligible Branches</div>
                <div className="mt-1 font-medium text-slate-900">
                  {event.eligibilityBranches.join(' · ')}
                </div>
                <div className="mt-1 text-slate-500">
                  Your Branch: {studentProfile.branch} ({branchOk ? 'Matched' : 'Not listed'})
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-slate-400">Academic Years</div>
                <div className="mt-1 font-mono tabular-nums font-medium text-slate-900">
                  Year {event.eligibilityYears.join(', ')}
                </div>
                <div className="mt-1 font-mono tabular-nums text-slate-500">
                  Your Year: Year {studentProfile.year} ({yearOk ? 'Matched' : 'Ineligible'})
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3">
                <div className="text-slate-400">CGPA Threshold</div>
                <div className="mt-1 font-mono tabular-nums font-medium text-slate-900">
                  Min {event.cgpaMin.toFixed(1)}
                </div>
                <div className="mt-1 font-mono tabular-nums text-slate-500">
                  Your CGPA: {studentProfile.cgpa.toFixed(1)} ({cgpaOk ? 'Meets cutoff' : 'Below cutoff'})
                </div>
              </div>
            </div>

            {/* Indexed NLP Tags (unboxed text with typographic separators) */}
            <div className="pt-1 text-xs text-slate-500">
              <span className="font-medium text-slate-700">Indexed Skills & Topics: </span>
              <span>{event.tags.join(' · ')}</span>
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5">
            <div className="text-xs text-slate-500">
              {isRegistered && (
                <span className="font-medium text-emerald-700">
                  Status: Confirmed Registration (ID: {existingRegistration.registrationId})
                </span>
              )}
              {isAttended && (
                <span className="font-medium text-blue-700">
                  Status: Attendance Verified by Organizer
                </span>
              )}
              {isCancelled && (
                <span className="font-medium text-red-700">
                  Status: Registration Cancelled (Terminal State)
                </span>
              )}
              {!existingRegistration && (
                <span>Instant registration adds this event to your academic portfolio.</span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Close
              </button>

              {isRegistered ? (
                <button
                  type="button"
                  disabled={isRegistering}
                  onClick={() => onCancelRegistration(existingRegistration, event)}
                  className="px-4 py-2 text-xs font-medium text-red-700 border border-red-200 bg-red-50 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  {isRegistering ? 'Updating...' : 'Cancel Registration'}
                </button>
              ) : isCancelled || isAttended ? (
                <button
                  type="button"
                  disabled
                  className="px-4 py-2 text-xs font-medium text-slate-400 bg-slate-100 rounded-lg cursor-not-allowed whitespace-nowrap"
                >
                  {isAttended ? 'Attendance Recorded' : 'Registration Closed (Cancelled)'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isRegistering}
                  onClick={() => onRegister(event)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 rounded-xl transition-all shadow-xs whitespace-nowrap disabled:opacity-50 font-['Outfit']"
                >
                  <span>
                    {isRegistering
                      ? 'Confirming...'
                      : isEligible
                      ? 'Confirm Registration'
                      : 'Register (With Waiver Note)'}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
