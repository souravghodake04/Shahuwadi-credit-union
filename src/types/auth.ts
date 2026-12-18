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

export const AUTH_USERS_STORAGE_KEY = 'patsanstha_auth_users_v2';
export const AUTH_SESSION_STORAGE_KEY = 'patsanstha_auth_session_v2';

export const DEFAULT_USERS: AppUser[] = [];

export function loadStoredUsers(): AppUser[] {
  try {
    const raw = localStorage.getItem(AUTH_USERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppUser[];
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (u) => u.id !== 'usr_admin_1' && u.id !== 'usr_user_1'
        );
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
