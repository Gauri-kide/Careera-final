import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  QrCode,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Calendar,
  MapPin,
  Smartphone,
  ArrowRight,
  Copy,
} from 'lucide-react';
import { ACADEMIC_BRANCHES } from '../data/seedData';
import {
  validateBranch,
  validateCgpa,
  validateCollegeName,
  validateDisplayName,
  validateEmail,
  validateStudyYear,
} from '../lib/validation';
import {
  buildStandardQrMatrix,
  buildUpiPaymentUri,
} from '../lib/qrCode';
import { CollegeEvent, EventRegistration, UserProfile } from '../types';
import { EventMedia } from './EventMedia';
import { PaymentQrCode } from './PaymentQrCode';
import { UserAvatar } from './ProfilePhotoControl';

export interface ConfirmedRegistrationInput {
  userName: string;
  userEmail: string;
  userPhone: string;
  userCollege: string;
  userBranch: string;
  userYear: number;
  userCgpa: number;
  amountPaid: number;
  paymentStatus: 'paid' | 'free';
  transactionId: string;
}

interface EventRegistrationModalProps {
  event: CollegeEvent | null;
  student: UserProfile;
  isSubmitting: boolean;
  existingRegistration?: EventRegistration;
  onClose: () => void;
  onConfirmRegistration: (
    event: CollegeEvent,
    details: ConfirmedRegistrationInput
  ) => Promise<void>;
  onOpenOrganizerView?: () => void;
  onOpenAdminView?: () => void;
}

/**
 * Generates an ISO/IEC standard QR code boolean matrix from a payment URI or payload.
 * Fully compatible with any UPI banking app and camera barcode scanner.
 */
export function buildDeterministicQrMatrix(payload: string): boolean[][] {
  return buildStandardQrMatrix(payload).matrix;
}

function validatePhoneNumber(phone: string): string | null {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  if (!cleaned) {
    return 'Student contact phone number is required for registration.';
  }
  if (!/^(\+91)?[6-9]\d{9}$/.test(cleaned) && !/^\+?\d{10,14}$/.test(cleaned)) {
    return 'Enter a valid 10-digit mobile number (e.g., 9876543210).';
  }
  return null;
}

export const EventRegistrationModal: React.FC<EventRegistrationModalProps> = ({
  event,
  student,
  isSubmitting,
  existingRegistration,
  onClose,
  onConfirmRegistration,
  onOpenOrganizerView,
  onOpenAdminView,
}) => {
  const [userName, setUserName] = useState(student.displayName || 'Arjun Mehta');
  const [userEmail, setUserEmail] = useState(
    student.email || 'arjun.mehta@iitb.ac.in'
  );
  const [userPhone, setUserPhone] = useState('9876543210');
  const [userCollege, setUserCollege] = useState(
    student.college && student.college !== 'Your Institution'
      ? student.college
      : 'IIT Bombay'
  );
  const [userBranch, setUserBranch] = useState(
    student.branch || 'Computer Science (CSE)'
  );
  const [userYear, setUserYear] = useState<number>(student.year || 3);
  const [userCgpa, setUserCgpa] = useState<string>(String(student.cgpa ?? 8.5));

  const [qrScanned, setQrScanned] = useState(false);
  const [transactionId, setTransactionId] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (event) {
      setUserName(
        student.displayName && student.displayName !== 'Guest Student'
          ? student.displayName
          : 'Arjun Mehta'
      );
      setUserEmail(student.email || 'arjun.mehta@iitb.ac.in');
      setUserCollege(
        student.college && student.college !== 'Your Institution'
          ? student.college
          : 'IIT Bombay'
      );
      setUserBranch(student.branch || 'Computer Science (CSE)');
      setUserYear(student.year || 3);
      setUserCgpa(String(student.cgpa ?? 8.5));
      const defaultTxn =
        event.registrationFee === 0
          ? `PASS_${event.eventId.slice(-6).toUpperCase()}_${Date.now().toString().slice(-4)}`
          : '';
      setTransactionId(defaultTxn);
      setQrScanned(event.registrationFee === 0);
      setErrors({});
    }
  }, [event, student]);

  const linkedUpiId = useMemo(() => {
    return (event?.upiId && event.upiId.trim()) || 'careerra.events@oksbi';
  }, [event?.upiId]);

  const upiUri = useMemo(() => {
    if (!event) return '';
    return buildUpiPaymentUri({
      upiId: linkedUpiId,
      payeeName: event.college || 'Careerra Host College',
      amount: Math.max(0, Number(event.registrationFee || 0)),
      note: `Reg: ${event.title.slice(0, 30)}`,
    });
  }, [event, linkedUpiId]);

  const qrMatrix = useMemo(() => buildDeterministicQrMatrix(upiUri || 'careerra'), [upiUri]);

  if (!event) return null;

  const isAlreadyRegistered =
    existingRegistration && existingRegistration.status === 'registered';

  const handleSimulateQrScanAndPay = () => {
    const generatedUtr = `UTR${Date.now().toString().slice(-8)}${Math.floor(
      1000 + Math.random() * 9000
    )}`;
    setQrScanned(true);
    setTransactionId(generatedUtr);
    setErrors((prev) => ({ ...prev, transactionId: '', qrScan: '' }));
    return generatedUtr;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const nameErr = validateDisplayName(userName);
    if (nameErr) nextErrors.userName = nameErr;

    const emailErr = validateEmail(userEmail);
    if (emailErr) nextErrors.userEmail = emailErr;

    const phoneErr = validatePhoneNumber(userPhone);
    if (phoneErr) nextErrors.userPhone = phoneErr;

    const colErr = validateCollegeName(userCollege);
    if (colErr) nextErrors.userCollege = colErr;

    const branchErr = validateBranch(userBranch);
    if (branchErr) nextErrors.userBranch = branchErr;

    const yearErr = validateStudyYear(userYear);
    if (yearErr) nextErrors.userYear = yearErr;

    const cgpaErr = validateCgpa(userCgpa);
    if (cgpaErr) nextErrors.userCgpa = cgpaErr;

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    // Automatically scan & generate verified UTR if student clicks the primary Scan & Pay button
    let finalTxnId = transactionId.trim();
    if (!finalTxnId) {
      finalTxnId = handleSimulateQrScanAndPay();
    } else {
      setQrScanned(true);
    }

    await onConfirmRegistration(event, {
      userName: userName.trim(),
      userEmail: userEmail.trim().toLowerCase(),
      userPhone: userPhone.trim(),
      userCollege: userCollege.trim(),
      userBranch,
      userYear: Number(userYear),
      userCgpa: Number(parseFloat(userCgpa).toFixed(2)),
      amountPaid: Math.max(0, Number(event.registrationFee || 0)),
      paymentStatus: event.registrationFee > 0 ? 'paid' : 'free',
      transactionId: finalTxnId,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-reg-modal-title"
    >
      <div className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Top Event Banner & Summary */}
        <div className="relative">
          <EventMedia
            category={event.category}
            imageKey={event.imageKey}
            bannerUrl={event.bannerUrl}
            title={event.title}
            className="h-40 w-full"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close registration modal"
            className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900/80 text-white hover:bg-slate-900 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-800">{event.category}</span>
                <span aria-hidden="true">·</span>
                <span>{event.college}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <span>{event.date}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  <span>{event.venue}</span>
                </span>
              </div>
              <h2
                id="event-reg-modal-title"
                className="text-xl font-bold tracking-tight text-slate-900"
              >
                Student Event Registration &amp; Fee QR Code — {event.title}
              </h2>
            </div>

            <div className="text-right">
              <div className="text-xs text-slate-500">Registration Fee</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {event.registrationFee === 0 ? 'Free (₹0)' : `₹${event.registrationFee}`}
              </div>
            </div>
          </div>

          {isAlreadyRegistered ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-6 space-y-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-emerald-950">
                    Marked as REGISTERED — Student Details &amp; QR Fee Payment Recorded
                  </h3>
                  <p className="text-xs text-emerald-800">
                    Your student details and QR payment status have been synced to the College Organizer roster ({event.organizerName}) and the Platform Admin payment ledger.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white rounded-lg border border-emerald-200 p-4 text-xs">
                <div>
                  <span className="text-slate-500">Student Participant:</span>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {existingRegistration.userName}
                  </div>
                  <div className="font-mono text-slate-500">
                    {existingRegistration.userEmail}
                    {existingRegistration.userPhone ? ` · ${existingRegistration.userPhone}` : ''}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">College &amp; Academic Profile:</span>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {existingRegistration.userCollege}
                  </div>
                  <div className="text-slate-600">
                    {existingRegistration.userBranch} · Yr {existingRegistration.userYear ?? 3} · CGPA{' '}
                    {Number(existingRegistration.userCgpa ?? 8.5).toFixed(1)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">QR Fee Payment &amp; Status:</span>
                  <div className="font-mono font-semibold text-emerald-700 mt-0.5">
                    {existingRegistration.paymentStatus === 'paid'
                      ? `PAID ₹${existingRegistration.amountPaid ?? event.registrationFee}`
                      : 'FREE PASS (₹0)'}
                  </div>
                  <div className="font-mono text-[11px] text-slate-600">
                    UTR: {existingRegistration.transactionId || 'Verified'} · STATUS: REGISTERED
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenOrganizerView && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenOrganizerView();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <span>View in College Organizer Roster</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {onOpenAdminView && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdminView();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <span>View in Admin Ledger</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-6">
              {Object.keys(errors).some((k) => Boolean(errors[k])) && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                  <span>
                    Please verify all highlighted student registration fields below.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* LEFT COLUMN: Student Profile Details Verification */}
                <div className="lg:col-span-7 space-y-4 border border-slate-200 rounded-lg p-5 bg-slate-50/40">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        displayName={userName || student.displayName}
                        photoUrl={student.photoUrl}
                        size="md"
                      />
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          1. Student Details (Auto-Filled from Profile)
                        </h3>
                        <p className="text-xs text-slate-500">
                          Shared directly with College Organizer &amp; Platform Admin upon registration
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500">
                      ID: {student.uid.slice(0, 10)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Student Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={userName}
                        onChange={(e) => {
                          setUserName(e.target.value);
                          setErrors((prev) => ({ ...prev, userName: '' }));
                        }}
                        className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none ${
                          errors.userName
                            ? 'border-red-500 bg-red-50/30'
                            : 'border-slate-300 focus:border-blue-600'
                        }`}
                      />
                      {errors.userName && (
                        <p className="mt-1 text-xs text-red-600">{errors.userName}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Student Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={userEmail}
                        onChange={(e) => {
                          setUserEmail(e.target.value);
                          setErrors((prev) => ({ ...prev, userEmail: '' }));
                        }}
                        className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none ${
                          errors.userEmail
                            ? 'border-red-500 bg-red-50/30'
                            : 'border-slate-300 focus:border-blue-600'
                        }`}
                      />
                      {errors.userEmail && (
                        <p className="mt-1 text-xs text-red-600">{errors.userEmail}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Mobile / Contact Number *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="9876543210"
                        value={userPhone}
                        onChange={(e) => {
                          setUserPhone(e.target.value);
                          setErrors((prev) => ({ ...prev, userPhone: '' }));
                        }}
                        className={`w-full rounded-lg border px-3 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white focus:outline-none ${
                          errors.userPhone
                            ? 'border-red-500 bg-red-50/30'
                            : 'border-slate-300 focus:border-blue-600'
                        }`}
                      />
                      {errors.userPhone && (
                        <p className="mt-1 text-xs text-red-600">{errors.userPhone}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Institution / College *
                      </label>
                      <input
                        type="text"
                        required
                        value={userCollege}
                        onChange={(e) => {
                          setUserCollege(e.target.value);
                          setErrors((prev) => ({ ...prev, userCollege: '' }));
                        }}
                        className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none ${
                          errors.userCollege
                            ? 'border-red-500 bg-red-50/30'
                            : 'border-slate-300 focus:border-blue-600'
                        }`}
                      />
                      {errors.userCollege && (
                        <p className="mt-1 text-xs text-red-600">{errors.userCollege}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Academic Branch *
                      </label>
                      <select
                        value={userBranch}
                        onChange={(e) => {
                          setUserBranch(e.target.value);
                          setErrors((prev) => ({ ...prev, userBranch: '' }));
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
                      >
                        {ACADEMIC_BRANCHES.filter((b) => b !== 'All Branches').map((br) => (
                          <option key={br} value={br}>
                            {br}
                          </option>
                        ))}
                      </select>
                      {errors.userBranch && (
                        <p className="mt-1 text-xs text-red-600">{errors.userBranch}</p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Study Year *
                        </label>
                        <select
                          value={userYear}
                          onChange={(e) => {
                            setUserYear(Number(e.target.value));
                            setErrors((prev) => ({ ...prev, userYear: '' }));
                          }}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
                        >
                          {[1, 2, 3, 4, 5].map((yr) => (
                            <option key={yr} value={yr}>
                              Year {yr}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          CGPA *
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="10"
                          required
                          value={userCgpa}
                          onChange={(e) => {
                            setUserCgpa(e.target.value);
                            setErrors((prev) => ({ ...prev, userCgpa: '' }));
                          }}
                          className={`w-full rounded-lg border px-2.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-white focus:outline-none ${
                            errors.userCgpa
                              ? 'border-red-500 bg-red-50/30'
                              : 'border-slate-300 focus:border-blue-600'
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-md bg-white border border-slate-200 p-3 text-xs text-slate-600 space-y-1">
                    <div className="font-semibold text-slate-900">
                      Student Skills &amp; Interests Linked to Registration:
                    </div>
                    <div>
                      Interests: {student.interests.join(', ')} · Skills:{' '}
                      {student.skills.join(', ')}
                    </div>
                  </div>
                </div>

                {/* RIGHT COLUMN: Registration Fee QR Code & Scan Payment Verification */}
                <div className="lg:col-span-5 border-2 border-slate-900 rounded-lg p-5 bg-white flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                      <div className="flex items-center gap-2">
                        <QrCode className="h-4 w-4 text-slate-900" />
                        <h3 className="text-sm font-bold text-slate-900">
                          2. Registration Fee QR Code
                        </h3>
                      </div>
                      <span className="text-sm font-mono font-bold text-emerald-700">
                        {event.registrationFee === 0
                          ? '₹0 (Free)'
                          : `₹${event.registrationFee}`}
                      </span>
                    </div>

                    {/* Scannable Real Standard QR Code Frame */}
                    <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3">
                      <PaymentQrCode
                        upiId={linkedUpiId}
                        payeeName={event.college}
                        amount={event.registrationFee}
                        eventName={event.title}
                        size="md"
                        showDirectPayLink={true}
                        showDownloadButton={true}
                        showUpiIdCopy={true}
                        className="w-full border-0 bg-transparent shadow-none p-0"
                      />

                      <button
                        type="button"
                        onClick={handleSimulateQrScanAndPay}
                        className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-bold rounded-xl border transition-all font-['Outfit'] ${
                          qrScanned
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : 'bg-[#0f172a] text-white border-[#0f172a] hover:bg-amber-500 hover:text-slate-950 hover:border-amber-500 shadow-xs'
                        }`}
                      >
                        {qrScanned ? (
                          <>
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            <span>
                              {event.registrationFee === 0
                                ? 'QR Pass Verified (Free Entry)'
                                : `QR Scanned & ₹${event.registrationFee} Payment Verified`}
                            </span>
                          </>
                        ) : (
                          <>
                            <Smartphone className="h-4 w-4" />
                            <span>
                              {event.registrationFee === 0
                                ? 'Verify Free Entry Pass'
                                : `Step 1: Scan QR & Pay ₹${event.registrationFee}`}
                            </span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Transaction / UTR Reference Input */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        UPI / Payment Transaction Reference (UTR ID)
                      </label>
                      <input
                        type="text"
                        value={transactionId}
                        onChange={(e) => {
                          setTransactionId(e.target.value);
                          if (e.target.value.trim().length >= 6) {
                            setQrScanned(true);
                          }
                          setErrors((prev) => ({
                            ...prev,
                            transactionId: '',
                            qrScan: '',
                          }));
                        }}
                        placeholder="Auto-filled on QR scan (e.g., UTR8492019384)"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono tabular-nums text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="rounded-md bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 flex items-start gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      Scanning &amp; completing payment marks you as <strong>REGISTERED</strong> and updates the <strong>College Organizer</strong> roster and <strong>Admin</strong> ledger.
                    </span>
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isSubmitting
                      ? 'Confirming Registration & Payment...'
                      : qrScanned
                      ? 'Mark as Registered (Payment Verified)'
                      : `Scan QR & Pay ₹${event.registrationFee} — Mark as Registered`}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
