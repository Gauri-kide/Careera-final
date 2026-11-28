export interface PredefinedAdminCredential {
  email: string;
  pass: string;
  displayName: string;
  role: 'admin';
  description: string;
}

export const PREDEFINED_ADMIN_CREDENTIALS: PredefinedAdminCredential[] = [
  {
    email: 'krishnasayam943@gmail.com',
    pass: '123456@943',
    displayName: 'Krishna Sayam (Platform Admin)',
    role: 'admin',
    description: 'Primary Platform Administrator account with system-level moderation, organizer verification, and payment auditing privileges.',
  },
  {
    email: 'admin@careerra.edu',
    pass: 'Admin@123',
    displayName: 'Platform Administrator',
    role: 'admin',
    description: 'Platform Admin account with full moderation, organizer verification, and payment auditing permissions.',
  },
];

export const PRIMARY_ADMIN_CREDENTIAL = PREDEFINED_ADMIN_CREDENTIALS[0];
