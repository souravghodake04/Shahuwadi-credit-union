export type UserRole = 'admin' | 'user';

export interface AppUser {
  id: string;
  username: string;
  email?: string;
  password: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  canEditAll?: boolean;
  createdAt: string;
}

export interface AuthSession {
  userId: string;
  username: string;
  email?: string;
  displayName: string;
  role: UserRole;
  canEditAll?: boolean;
}

export const AUTH_USERS_STORAGE_KEY = 'patsanstha_auth_users_v1';
export const AUTH_SESSION_STORAGE_KEY = 'patsanstha_auth_session_v1';

export const DEFAULT_USERS: AppUser[] = [
  {
    id: 'usr_admin_1',
    username: 'admin',
    email: 'admin@gmail.com',
    password: 'admin123',
    displayName: 'प्रशासक (Admin)',
    role: 'admin',
    active: true,
    createdAt: '2025-06-01',
  },
  {
    id: 'usr_user_1',
    username: 'user',
    email: 'user@gmail.com',
    password: 'user123',
    displayName: 'वापरकर्ता (User)',
    role: 'user',
    active: true,
    createdAt: '2025-06-01',
  },
];

export function loadStoredUsers(): AppUser[] {
  try {
    const raw = localStorage.getItem(AUTH_USERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppUser[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((u) => {
          if (u.id === 'usr_admin_1' && !u.email) {
            return { ...u, email: 'admin@gmail.com' };
          }
          if (u.id === 'usr_user_1' && !u.email) {
            return { ...u, email: 'user@gmail.com' };
          }
          return u;
        });
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return DEFAULT_USERS;
}

export function loadStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AuthSession;
      if (parsed && parsed.username && (parsed.role === 'admin' || parsed.role === 'user')) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return null;
}
