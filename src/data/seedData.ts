import { EventCategory } from '../types';

export const EVENT_CATEGORIES: EventCategory[] = [
  'AI/ML',
  'Web Dev',
  'Cyber Security',
  'Cultural',
  'Robotics',
  'Design',
];

export const ACADEMIC_BRANCHES: string[] = [
  'All Branches',
  'Computer Science (CSE)',
  'Electronics & Communication (ECE)',
  'Mechanical & Robotics (ME)',
  'Design & Human-Computer Interaction',
  'Electrical Engineering (EEE)',
  'Information Technology (IT)',
];

// Used strictly to clean up any dummy or test records that may have been written to Firestore or backend in earlier sessions
export const LEGACY_DEMO_EVENT_IDS: string[] = [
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
  'evt_intercollege_aiml_2026',
  'evt_intercollege_webdev_2026',
  'evt_intercollege_robotics_2026',
  'evt_intercollege_cultural_bands',
  'evt_intercollege_cultural_dance',
  'evt_intercollege_workshop_pytorch',
  'evt_intercollege_guest_pronite',
  'evt_1791792745626',
];

export const LEGACY_DEMO_USER_IDS: string[] = [
  'stu_aarav_cse',
  'stu_priya_ece',
  'stu_rohan_des',
  'usr_organizer_iitb',
  'usr_student_arjun',
  'usr_student_sanket',
  'usr_student_priya',
  'usr_student_ananya',
  'ztvNiKeRJBe0pg9Sn2nAz9gIuHa2',
  'L2mzsS20k2aMgS8cUwN7FdWKcO22',
];

export const DEFAULT_INITIAL_EVENTS: any[] = [];

