export type UserRole = 'admin' | 'user';

export interface AppUser {
  id: string;
  username: string;
  email?: string;
  /** Stored as salted SHA-256 hash (`sha256:<salt>:<hex>`) in Firestore */
  password: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  canEditAll?: boolean;
  /** Grants access to the Admin Panel (always true for role === 'admin') */
  canAccessAdminPanel?: boolean;
  createdAt: string;
}

export interface AuthSession {
  sessionId?: string;
  userId: string;
  username: string;
  email?: string;
  displayName: string;
  role: UserRole;
  canEditAll?: boolean;
  canAccessAdminPanel?: boolean;
  loginPortal?: 'admin' | 'user';
}
