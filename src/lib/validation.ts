import { ACADEMIC_BRANCHES, EVENT_CATEGORIES } from '../data/seedData';
import { EventCategory } from '../types';

export const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const NAME_HAS_LETTERS_REGEX = /[a-zA-Z]{2,}/;
export const DATE_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function validateEmail(email: string): string | null {
  const trimmed = (email || '').trim();
  if (!trimmed) {
    return 'Email address is required.';
  }
  if (trimmed.length < 5 || trimmed.length > 254) {
    return 'Email address must be between 5 and 254 characters.';
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'Please enter a valid email address (e.g., name@college.edu).';
  }
  return null;
}

export function validatePassword(password: string, isSignup = false): string | null {
  const raw = password || '';
  if (!raw) {
    return 'Password is required.';
  }
  if (raw.length < 6) {
    return 'Password must be at least 6 characters long.';
  }
  if (raw.length > 128) {
    return 'Password cannot exceed 128 characters.';
  }
  if (isSignup && (!/[a-zA-Z]/.test(raw) || !/[0-9]/.test(raw))) {
    return 'Password must contain at least one letter and one number.';
  }
  return null;
}

export function validateDisplayName(name: string): string | null {
  const trimmed = (name || '').trim();
  if (!trimmed) {
    return 'Full name is required.';
  }
  if (trimmed.length < 2 || trimmed.length > 100) {
    return 'Full name must be between 2 and 100 characters.';
  }
  if (!NAME_HAS_LETTERS_REGEX.test(trimmed)) {
    return 'Full name must include at least 2 alphabetic characters.';
  }
  return null;
}

export function validateCollegeName(college: string): string | null {
  const trimmed = (college || '').trim();
  if (!trimmed) {
    return 'College or institution name is required.';
  }
  if (trimmed.length < 2 || trimmed.length > 150) {
    return 'College name must be between 2 and 150 characters.';
  }
  if (!NAME_HAS_LETTERS_REGEX.test(trimmed)) {
    return 'Please enter a valid college or institution name.';
  }
  return null;
}

export function validateBranch(branch: string): string | null {
  const trimmed = (branch || '').trim();
  const validBranches = ACADEMIC_BRANCHES.filter((b) => b !== 'All Branches');
  if (!trimmed || !validBranches.includes(trimmed)) {
    return 'Please select a valid academic branch from the list.';
  }
  return null;
}

export function validateStudyYear(year: number | string): string | null {
  const num = Number(year);
  if (Number.isNaN(num) || !Number.isInteger(num) || num < 1 || num > 6) {
    return 'Study year must be an integer between 1 and 6.';
  }
  return null;
}

export function validateCgpa(cgpa: number | string): string | null {
  const rawStr = String(cgpa ?? '').trim();
  if (rawStr === '') {
    return 'CGPA is required (enter 0.0 to 10.0).';
  }
  const num = Number(rawStr);
  if (Number.isNaN(num) || num < 0 || num > 10) {
    return 'CGPA must be a valid number between 0.0 and 10.0.';
  }
  return null;
}

export function validatePhotoUrl(url: string): string | null {
  const trimmed = (url || '').trim();
  if (!trimmed) return null; // Optional unless user enters a value
  if (trimmed.length > 200000) {
    return 'Profile photo data exceeds maximum size limit.';
  }
  if (
    !trimmed.startsWith('https://') &&
    !trimmed.startsWith('http://') &&
    !trimmed.startsWith('data:image/')
  ) {
    return 'Profile photo URL must start with https:// or be an uploaded image.';
  }
  return null;
}

export function validateInterests(interests: string[]): string | null {
  if (!Array.isArray(interests) || interests.length === 0) {
    return 'Select at least one preferred event category.';
  }
  if (interests.length > 15) {
    return 'You can select up to 15 preferred categories.';
  }
  const invalid = interests.some(
    (c) => !EVENT_CATEGORIES.includes(c as EventCategory)
  );
  if (invalid) {
    return 'One or more selected categories are invalid.';
  }
  return null;
}

export function validateSkillsList(skills: string[]): string | null {
  if (!Array.isArray(skills) || skills.length === 0) {
    return 'Enter at least one technical or creative skill.';
  }
  if (skills.length > 20) {
    return 'Maximum 20 skills are allowed.';
  }
  for (const s of skills) {
    const clean = (s || '').trim();
    if (clean.length < 1 || clean.length > 60) {
      return 'Each skill must be between 1 and 60 characters.';
    }
  }
  return null;
}

export function validateSingleSkill(skill: string, existingSkills: string[]): string | null {
  const trimmed = (skill || '').trim();
  if (!trimmed) {
    return 'Please enter a skill name before adding.';
  }
  if (trimmed.length < 2 || trimmed.length > 60) {
    return 'Skill name must be between 2 and 60 characters.';
  }
  if (!/[a-zA-Z0-9]/.test(trimmed)) {
    return 'Skill name must contain letters or numbers.';
  }
  if (existingSkills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
    return `"${trimmed}" is already in your skill list.`;
  }
  if (existingSkills.length >= 20) {
    return 'You have reached the maximum of 20 skills.';
  }
  return null;
}

export interface EventFormValidationInput {
  title: string;
  college: string;
  category: EventCategory;
  venue: string;
  date: string;
  deadline: string;
  registrationFee: string | number;
  upiId?: string;
  cgpaMin: string | number;
  description: string;
  tags: string[];
  eligibilityBranches: string[];
  eligibilityYears: number[];
  rules: string;
}

export function validateEventForm(
  input: EventFormValidationInput
): Record<string, string> {
  const errors: Record<string, string> = {};

  const title = (input.title || '').trim();
  if (!title) {
    errors.title = 'Event title is required.';
  } else if (title.length < 3 || title.length > 160) {
    errors.title = 'Event title must be between 3 and 160 characters.';
  }

  const collegeErr = validateCollegeName(input.college);
  if (collegeErr) {
    errors.college = collegeErr;
  }

  if (!EVENT_CATEGORIES.includes(input.category)) {
    errors.category = 'Please select a valid event category.';
  }

  const venue = (input.venue || '').trim();
  if (!venue) {
    errors.venue = 'Campus venue or mode is required.';
  } else if (venue.length < 2 || venue.length > 150) {
    errors.venue = 'Venue must be between 2 and 150 characters.';
  }

  const date = (input.date || '').trim();
  if (!date || !DATE_ISO_REGEX.test(date)) {
    errors.date = 'Valid event date (YYYY-MM-DD) is required.';
  }

  const deadline = (input.deadline || '').trim();
  if (!deadline || !DATE_ISO_REGEX.test(deadline)) {
    errors.deadline = 'Valid registration deadline (YYYY-MM-DD) is required.';
  } else if (date && DATE_ISO_REGEX.test(date) && deadline > date) {
    errors.deadline = 'Registration deadline must be on or before the event date.';
  }

  const feeStr = String(input.registrationFee ?? '').trim();
  const feeNum = Number(feeStr);
  if (feeStr === '' || Number.isNaN(feeNum) || feeNum < 0 || feeNum > 100000) {
    errors.registrationFee = 'Registration fee must be between ₹0 and ₹100,000.';
  }

  if (feeNum > 0) {
    const upi = (input.upiId || '').trim();
    if (!upi) {
      errors.upiId = 'UPI ID is required to link registration fees and generate the payment QR code.';
    } else if (!/^[\w.\-_]{2,}@[\w.\-_]{2,}$/.test(upi)) {
      errors.upiId = 'Enter a valid UPI ID (e.g. college.events@oksbi, fest2026@icici).';
    }
  } else if (input.upiId && input.upiId.trim().length > 0) {
    const upi = input.upiId.trim();
    if (upi.includes('@') && !/^[\w.\-_]{2,}@[\w.\-_]{2,}$/.test(upi)) {
      errors.upiId = 'Enter a valid UPI ID (e.g. college.events@oksbi, fest2026@icici).';
    }
  }

  const cgpaError = validateCgpa(input.cgpaMin);
  if (cgpaError) {
    errors.cgpaMin = cgpaError;
  }

  const desc = (input.description || '').trim();
  if (!desc) {
    errors.description = 'Event description is required.';
  } else if (desc.length < 10 || desc.length > 2500) {
    errors.description = 'Description must be between 10 and 2,500 characters.';
  }

  if (!Array.isArray(input.tags) || input.tags.length === 0) {
    errors.tags = 'Provide at least 1 skill or topic tag (max 10).';
  } else if (input.tags.length > 10) {
    errors.tags = 'Maximum 10 tags are allowed.';
  }

  if (!Array.isArray(input.eligibilityBranches) || input.eligibilityBranches.length === 0) {
    errors.eligibilityBranches = 'Select at least one eligible academic branch.';
  }

  if (!Array.isArray(input.eligibilityYears) || input.eligibilityYears.length === 0) {
    errors.eligibilityYears = 'Select at least one eligible study year.';
  }

  const rules = (input.rules || '').trim();
  if (!rules) {
    errors.rules = 'Competition rules and guidelines are required.';
  } else if (rules.length < 5 || rules.length > 1500) {
    errors.rules = 'Rules must be between 5 and 1,500 characters.';
  }

  return errors;
}
