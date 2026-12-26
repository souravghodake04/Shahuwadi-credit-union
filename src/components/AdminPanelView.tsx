import { useMemo, useState } from 'react';
import {
  ShieldCheck,
  UserPlus,
  Users,
  KeyRound,
  Trash2,
  CheckCircle2,
  Ban,
  UserCheck,
  UserX,
  Search,
  Mail,
  Eye,
  EyeOff,
} from 'lucide-react';
import type { AppUser, AuthSession, UserRole } from '../types/auth';

interface AdminPanelViewProps {
  session: AuthSession;
  users: AppUser[];
  onAddUser: (user: Omit<AppUser, 'id' | 'createdAt'>) => Promise<boolean> | boolean;
  onSetActive: (userId: string, active: boolean) => Promise<void> | void;
  onSetCanEditAll: (userId: string, canEditAll: boolean) => Promise<void> | void;
  onSetCanAccessAdminPanel: (userId: string, canAccess: boolean) => Promise<void> | void;
  onChangeRole: (userId: string, role: UserRole) => Promise<void> | void;
  onUpdatePassword: (userId: string, newPassword: string) => Promise<boolean> | boolean;
  onDeleteUser: (userId: string) => Promise<void> | void;
  onNotify: (text: string, type?: 'success' | 'error') => void;
}

export function AdminPanelView({
  session,
  users,
  onAddUser,
  onSetActive,
  onSetCanEditAll,
  onSetCanAccessAdminPanel,
  onChangeRole,
  onUpdatePassword,
  onDeleteUser,
  onNotify,
}: AdminPanelViewProps) {
  // Add new user / admin form state
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('user');
  const [newActive, setNewActive] = useState(true);
  const [newCanAccessAdminPanel, setNewCanAccessAdminPanel] = useState(false);
  const [newCanEditAll, setNewCanEditAll] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  // Filter & search state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<
    'all' | 'admin_panel' | 'active' | 'blocked'
  >('all');

  // Inline password edit state
  const [editingPasswordId, setEditingPasswordId] = useState<string | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');

  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.active).length;
    const blocked = total - active;
    const adminPanelAccess = users.filter(
      (u) => u.role === 'admin' || Boolean(u.canAccessAdminPanel)
    ).length;
    const activeAdmins = users.filter((u) => u.role === 'admin' && u.active).length;
    return { total, active, blocked, adminPanelAccess, activeAdmins };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const hasAdminAccess = u.role === 'admin' || Boolean(u.canAccessAdminPanel);
      if (filterStatus === 'admin_panel' && !hasAdminAccess) return false;
      if (filterStatus === 'active' && !u.active) return false;
      if (filterStatus === 'blocked' && u.active) return false;
      if (q) {
        const hay = `${u.displayName} ${u.username} ${u.email ?? ''} ${u.role}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, searchQuery, filterStatus]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = username.trim().toLowerCase();
    const cleanName = displayName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (!cleanUsername || !cleanName || !cleanPassword) return;

    if (cleanPassword.length < 4) {
      onNotify('पासवर्ड किमान ४ अक्षरांचा असावा!', 'error');
      return;
    }

    if (users.some((u) => u.username.toLowerCase() === cleanUsername)) {
      onNotify(`"${cleanUsername}" हे युजरनेम आधीच अस्तित्वात आहे!`, 'error');
      return;
    }

    if (
      cleanEmail &&
      users.some((u) => u.email && u.email.toLowerCase() === cleanEmail)
    ) {
      onNotify(`"${cleanEmail}" हा ईमेल आधीच नोंदणीकृत आहे!`, 'error');
      return;
    }

    setIsCreating(true);
    try {
      const ok = await onAddUser({
        displayName: cleanName,
        username: cleanUsername,
        email: cleanEmail || undefined,
        password: cleanPassword,
        role,
        active: newActive,
        canEditAll: role === 'admin' ? true : newCanEditAll,
        canAccessAdminPanel: role === 'admin' ? true : newCanAccessAdminPanel,
      });

      if (ok !== false) {
        setDisplayName('');
        setEmail('');
        setUsername('');
        setPassword('');
        setRole('user');
        setNewActive(true);
        setNewCanAccessAdminPanel(false);
        setNewCanEditAll(false);
      }
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="animate-fade-slide-up space-y-6">
      {/* Top Overview */}
      <div className="bg-[#dde6f2]/95 backdrop-blur-xs rounded-3xl border border-indigo-200/80 p-5 sm:p-6 shadow-md shadow-slate-900/5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200/80">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-900 text-amber-300 shadow-lg shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                अ‍ॅडमिन पॅनेल (Admin Panel & Access Control)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                येथून तुम्ही नवीन युजर व अ‍ॅडमिन जोडू शकता आणि प्रत्येकाला युजर प्रवेश, अ‍ॅडमिन पॅनेल प्रवेश व पूर्ण बदल अधिकार देऊ शकता (सर्व डेटा थेट Firebase मध्ये जतन होतो)
              </p>
            </div>
          </div>

          <span className="px-3.5 py-2 rounded-xl bg-slate-900 text-amber-300 text-xs font-bold inline-flex items-center gap-2 self-start md:self-auto shrink-0">
            <ShieldCheck className="w-4 h-4" />
            लॉगिन: {session.displayName}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-2xl bg-slate-900 text-white flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-cyan-300 uppercase">
                एकूण खाती
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">
                {stats.total}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-300">
                Firebase मध्ये नोंदणीकृत
              </p>
            </div>
            <Users className="w-7 h-7 text-cyan-300/80 shrink-0" />
          </div>

          <div className="p-4 rounded-2xl bg-indigo-50/90 border border-indigo-200 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-indigo-700 uppercase">
                अ‍ॅडमिन पॅनेल प्रवेश
              </p>
              <p className="mt-1 text-2xl font-extrabold text-indigo-950 tabular-nums">
                {stats.adminPanelAccess}
              </p>
              <p className="mt-0.5 text-[11px] text-indigo-700">
                Admin + Admin Panel Access
              </p>
            </div>
            <ShieldCheck className="w-7 h-7 text-indigo-600 shrink-0" />
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-emerald-700 uppercase">
                युजर प्रवेश सुरू (Active)
              </p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-950 tabular-nums">
                {stats.active}
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-700">
                लॉगिन परवानगी असलेले
              </p>
            </div>
            <UserCheck className="w-7 h-7 text-emerald-600 shrink-0" />
          </div>

          <div className="p-4 rounded-2xl bg-rose-50/90 border border-rose-200 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-rose-700 uppercase">
                प्रवेश बंद (Blocked)
              </p>
              <p className="mt-1 text-2xl font-extrabold text-rose-950 tabular-nums">
                {stats.blocked}
              </p>
              <p className="mt-0.5 text-[11px] text-rose-700">
                प्रवेश थांबवलेली खाती
              </p>
            </div>
            <UserX className="w-7 h-7 text-rose-600 shrink-0" />
          </div>
        </div>
      </div>

      {/* Add New User / Admin Form */}
      <div className="bg-[#dde6f2] rounded-3xl border border-indigo-200/80 p-5 sm:p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <div className="p-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white">
            <UserPlus className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              नवीन युजर / अ‍ॅडमिन खाते जोडा (Add User / Admin)
            </h3>
            <p className="text-[11px] text-slate-500">
              नवीन युजर किंवा अ‍ॅडमिन तयार करून त्यांना युजर व अ‍ॅडमिन पॅनेल प्रवेश थेट द्या
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                पूर्ण नाव *
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="उदा. राजेश पाटील"
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Gmail (ईमेल)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                युजरनेम (Username) *
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="उदा. rajesh"
                className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                पासवर्ड (Password) *
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="किमान ४ अक्षरे"
                  className="w-full pl-3 pr-8 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((p) => !p)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showNewPassword ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                भूमिका (Role)
              </label>
              <select
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRole;
                  setRole(nextRole);
                  if (nextRole === 'admin') {
                    setNewCanAccessAdminPanel(true);
                    setNewCanEditAll(true);
                  }
                }}
                className="w-full px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="user">युजर (User)</option>
                <option value="admin">अ‍ॅडमिन (Admin)</option>
              </select>
            </div>
          </div>

          {/* Access Checkboxes + Submit */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/80">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={newActive}
                  onChange={(e) => setNewActive(e.target.checked)}
                  className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer"
                />
                <span>युजर प्रवेश (User Access)</span>
              </label>

              <label
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border font-bold select-none ${
                  role === 'admin'
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-800 opacity-80 cursor-not-allowed'
                    : 'bg-slate-50 border-slate-200 text-slate-700 cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={role === 'admin'}
                  checked={role === 'admin' ? true : newCanAccessAdminPanel}
                  onChange={(e) => setNewCanAccessAdminPanel(e.target.checked)}
                  className="accent-indigo-600 w-3.5 h-3.5 cursor-pointer"
                />
                <span>अ‍ॅडमिन पॅनेल प्रवेश (Admin Panel Access)</span>
              </label>

              <label
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border font-bold select-none ${
                  role === 'admin'
                    ? 'bg-blue-50 border-blue-200 text-blue-800 opacity-80 cursor-not-allowed'
                    : 'bg-slate-50 border-slate-200 text-slate-700 cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={role === 'admin'}
                  checked={role === 'admin' ? true : newCanEditAll}
                  onChange={(e) => setNewCanEditAll(e.target.checked)}
                  className="accent-blue-600 w-3.5 h-3.5 cursor-pointer"
                />
                <span>पूर्ण बदल अधिकार (Full Edit)</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={isCreating}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {isCreating ? 'Firebase मध्ये जोडत आहे...' : 'नवीन खाते जोडा'}
            </button>
          </div>
        </form>
      </div>

      {/* Users List & Access Control Table */}
      <div className="bg-[#dde6f2] rounded-3xl border border-indigo-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-indigo-200/80 bg-[#d4dfee] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            <h3 className="font-extrabold text-slate-900 text-sm">
              नोंदणीकृत अ‍ॅडमिन व युजर खाती आणि प्रवेश नियंत्रण ({filteredUsers.length} / {users.length})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="नाव, ईमेल किंवा युजरनेम शोधा..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-[#dde6f2] focus:bg-white focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="inline-flex flex-wrap rounded-xl bg-slate-200/80 p-1 text-[11px] font-bold gap-0.5">
              {(
                [
                  { key: 'all', label: `सर्व (${stats.total})` },
                  { key: 'admin_panel', label: `अ‍ॅडमिन पॅनेल (${stats.adminPanelAccess})` },
                  { key: 'active', label: `सक्रिय (${stats.active})` },
                  { key: 'blocked', label: `बंद (${stats.blocked})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterStatus(tab.key)}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    filterStatus === tab.key
                      ? 'bg-[#dde6f2] text-indigo-800 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="tally-scroll overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="px-3.5 py-3 text-left font-bold border-r border-slate-700">
                  नाव व ईमेल
                </th>
                <th className="px-3 py-3 text-left font-bold border-r border-slate-700">
                  युजरनेम
                </th>
                <th className="px-3 py-3 text-center font-bold border-r border-slate-700">
                  भूमिका (Role)
                </th>
                <th className="px-3 py-3 text-center font-bold border-r border-slate-700">
                  युजर प्रवेश (User Access)
                </th>
                <th className="px-3 py-3 text-center font-bold border-r border-slate-700">
                  अ‍ॅडमिन पॅनेल प्रवेश
                </th>
                <th className="px-3 py-3 text-center font-bold border-r border-slate-700">
                  पूर्ण बदल (Full Edit)
                </th>
                <th className="px-3 py-3 text-left font-bold border-r border-slate-700">
                  पासवर्ड
                </th>
                <th className="px-3 py-3 text-center font-bold">हटवा</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    कोणताही युजर सापडला नाही.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.id === session.userId;
                  const isLastActiveAdmin =
                    u.role === 'admin' && u.active && stats.activeAdmins <= 1;
                  const isEditingPw = editingPasswordId === u.id;
                  const hasAdminAccess =
                    u.role === 'admin' || Boolean(u.canAccessAdminPanel);

                  return (
                    <tr
                      key={u.id}
                      className={`transition-colors ${
                        u.active
                          ? 'bg-[#dde6f2] hover:bg-indigo-50/40'
                          : 'bg-rose-50/40 hover:bg-rose-50/70'
                      }`}
                    >
                      <td className="px-3.5 py-2.5 border-r border-slate-200">
                        <p className="font-bold text-slate-900">
                          {u.displayName}
                          {isSelf && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                              तुम्ही
                            </span>
                          )}
                        </p>
                        {u.email && (
                          <p className="text-[11px] text-slate-500 inline-flex items-center gap-1 mt-0.5">
                            <Mail className="w-3 h-3" />
                            {u.email}
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-2.5 font-mono text-slate-700 border-r border-slate-200">
                        {u.username}
                      </td>

                      <td className="px-3 py-2.5 text-center border-r border-slate-200">
                        <select
                          disabled={isSelf || isLastActiveAdmin}
                          value={u.role}
                          onChange={(e) =>
                            void onChangeRole(u.id, e.target.value as UserRole)
                          }
                          title={
                            isSelf
                              ? 'तुमचा स्वतःचा Role बदलता येत नाही'
                              : isLastActiveAdmin
                                ? 'किमान एक सक्रिय Admin आवश्यक आहे'
                                : 'Role बदला'
                          }
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold border border-slate-300 bg-slate-50 ${
                            isSelf || isLastActiveAdmin
                              ? 'opacity-60 cursor-not-allowed'
                              : 'cursor-pointer'
                          }`}
                        >
                          <option value="user">User</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>

                      {/* User Login Access */}
                      <td className="px-3 py-2.5 text-center border-r border-slate-200">
                        {isSelf || isLastActiveAdmin ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                            <CheckCircle2 className="w-3 h-3" /> True
                          </span>
                        ) : (
                          <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
                            <button
                              type="button"
                              onClick={() => !u.active && void onSetActive(u.id, true)}
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                                u.active
                                  ? 'bg-emerald-600 text-white shadow-2xs'
                                  : 'text-slate-500 hover:bg-emerald-50 hover:text-emerald-700'
                              }`}
                              title="युजर प्रवेश सक्रिय करा (True)"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              True
                            </button>
                            <button
                              type="button"
                              onClick={() => u.active && void onSetActive(u.id, false)}
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                                !u.active
                                  ? 'bg-rose-600 text-white shadow-2xs'
                                  : 'text-slate-500 hover:bg-rose-50 hover:text-rose-700'
                              }`}
                              title="युजर प्रवेश बंद करा (False)"
                            >
                              <Ban className="w-3 h-3" />
                              False
                            </button>
                          </div>
                        )}
                      </td>

                      {/* Admin Panel Access */}
                      <td className="px-3 py-2.5 text-center border-r border-slate-200">
                        {u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-900 text-amber-300">
                            <ShieldCheck className="w-3 h-3" /> Admin (True)
                          </span>
                        ) : isSelf ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800">
                            <ShieldCheck className="w-3 h-3" /> True
                          </span>
                        ) : (
                          <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
                            <button
                              type="button"
                              onClick={() =>
                                !hasAdminAccess &&
                                void onSetCanAccessAdminPanel(u.id, true)
                              }
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                hasAdminAccess
                                  ? 'bg-indigo-600 text-white shadow-2xs'
                                  : 'text-slate-500 hover:bg-indigo-50 hover:text-indigo-700'
                              }`}
                              title="अ‍ॅडमिन पॅनेल प्रवेश द्या (True)"
                            >
                              True
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                hasAdminAccess &&
                                void onSetCanAccessAdminPanel(u.id, false)
                              }
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                !hasAdminAccess
                                  ? 'bg-slate-700 text-white shadow-2xs'
                                  : 'text-slate-500 hover:bg-slate-200 hover:text-slate-800'
                              }`}
                              title="अ‍ॅडमिन पॅनेल प्रवेश बंद करा (False)"
                            >
                              False
                            </button>
                          </div>
                        )}
                      </td>

                      {/* Full Edit */}
                      <td className="px-3 py-2.5 text-center border-r border-slate-200">
                        {u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800">
                            सर्व अधिकार
                          </span>
                        ) : (
                          <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
                            <button
                              type="button"
                              onClick={() =>
                                !u.canEditAll && void onSetCanEditAll(u.id, true)
                              }
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                u.canEditAll
                                  ? 'bg-blue-600 text-white shadow-2xs'
                                  : 'text-slate-500 hover:bg-blue-50 hover:text-blue-700'
                              }`}
                              title="पूर्ण बदल परवानगी द्या (True)"
                            >
                              True
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                u.canEditAll && void onSetCanEditAll(u.id, false)
                              }
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                !u.canEditAll
                                  ? 'bg-slate-700 text-white shadow-2xs'
                                  : 'text-slate-500 hover:bg-slate-200 hover:text-slate-800'
                              }`}
                              title="फक्त रक्कम बदलता येईल (False)"
                            >
                              False
                            </button>
                          </div>
                        )}
                      </td>

                      {/* Password Change */}
                      <td className="px-3 py-2.5 border-r border-slate-200">
                        {isEditingPw ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={newPasswordInput}
                              onChange={(e) => setNewPasswordInput(e.target.value)}
                              placeholder="नवीन पासवर्ड"
                              className="px-2 py-1 text-xs bg-white border border-indigo-400 rounded-lg focus:outline-none w-28"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const trimmed = newPasswordInput.trim();
                                if (trimmed.length < 4) {
                                  onNotify('पासवर्ड किमान ४ अक्षरांचा असावा!', 'error');
                                  return;
                                }
                                await onUpdatePassword(u.id, trimmed);
                                setEditingPasswordId(null);
                                setNewPasswordInput('');
                              }}
                              className="px-2 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold cursor-pointer"
                            >
                              सेव्ह
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPasswordId(null);
                                setNewPasswordInput('');
                              }}
                              className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                            >
                              रद्द
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPasswordId(u.id);
                              setNewPasswordInput('');
                            }}
                            className="inline-flex items-center gap-1 text-indigo-700 hover:text-indigo-900 hover:underline font-semibold cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            बदला
                          </button>
                        )}
                      </td>

                      {/* Delete */}
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          disabled={isSelf || isLastActiveAdmin}
                          onClick={() => {
                            if (
                              window.confirm(
                                `"${u.displayName}" (@${u.username}) हे खाते कायमचे हटवायचे का?`
                              )
                            ) {
                              void onDeleteUser(u.id);
                            }
                          }}
                          title={
                            isSelf
                              ? 'तुमचे स्वतःचे खाते हटवता येत नाही'
                              : isLastActiveAdmin
                                ? 'शेवटचे सक्रिय अ‍ॅडमिन खाते हटवता येत नाही'
                                : 'खाते हटवा'
                          }
                          className={`p-1.5 rounded-lg transition-colors ${
                            isSelf || isLastActiveAdmin
                              ? 'text-slate-300 cursor-not-allowed'
                              : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer'
                          }`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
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
  );
}
