import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Users,
  ShieldCheck,
  UserCheck,
  UserX,
  Search,
  UserPlus,
  KeyRound,
  Trash2,
  CheckCircle2,
  Ban,
  Mail,
} from 'lucide-react';
import type { AppUser, AuthSession, UserRole } from '../types/auth';

interface UserAccessModalProps {
  session: AuthSession;
  users: AppUser[];
  onClose: () => void;
  onAddUser: (user: Omit<AppUser, 'id' | 'createdAt'>) => void;
  onSetActive: (userId: string, active: boolean) => void;
  onSetCanEditAll: (userId: string, canEditAll: boolean) => void;
  onChangeRole: (userId: string, role: UserRole) => void;
  onUpdatePassword: (userId: string, newPassword: string) => void;
  onDeleteUser: (userId: string) => void;
  onNotify: (text: string, type?: 'success' | 'error') => void;
}

export function UserAccessModal({
  session,
  users,
  onClose,
  onAddUser,
  onSetActive,
  onSetCanEditAll,
  onChangeRole,
  onUpdatePassword,
  onDeleteUser,
  onNotify,
}: UserAccessModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'blocked'>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  // New user form
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('user');

  // Password change inline
  const [editingPwId, setEditingPwId] = useState<string | null>(null);
  const [newPw, setNewPw] = useState('');

  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.active).length;
    const blocked = total - active;
    return { total, active, blocked };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (filterStatus === 'active' && !u.active) return false;
      if (filterStatus === 'blocked' && u.active) return false;
      if (q) {
        const hay = `${u.displayName} ${u.username} ${u.email ?? ''} ${u.role}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, searchQuery, filterStatus]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim();
    const cleanUser = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName || !cleanUser || !password.trim()) return;

    if (users.some((u) => u.username.toLowerCase() === cleanUser)) {
      onNotify(`"${cleanUser}" हे युजरनेम आधीच अस्तित्वात आहे!`, 'error');
      return;
    }
    if (
      cleanEmail &&
      users.some((u) => u.email && u.email.toLowerCase() === cleanEmail)
    ) {
      onNotify(`"${cleanEmail}" हा ईमेल आधीच नोंदणीकृत आहे!`, 'error');
      return;
    }

    onAddUser({
      displayName: cleanName,
      username: cleanUser,
      email: cleanEmail || undefined,
      password: password.trim(),
      role,
      active: true,
    });

    setDisplayName('');
    setEmail('');
    setUsername('');
    setPassword('');
    setRole('user');
    setShowAddForm(false);
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-4">
      <div className="animate-fade-slide-up bg-[#dde6f2] rounded-3xl shadow-2xl ring-1 ring-slate-900/10 border border-slate-200/80 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#dde6f2]/10 border border-white/15">
              <ShieldCheck className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight">
                युजर प्रवेश नियंत्रण (User Access Management)
              </h2>
              <p className="text-xs text-slate-300">
                एकूण नोंदणीकृत युजर्स पहा आणि कोणाला परवानगी (Access) द्यायची ते ठरवा
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-[#dde6f2]/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto tally-scroll p-5 sm:p-6 space-y-5">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-slate-900 text-white flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-cyan-300 uppercase">
                  एकूण युजर्स
                </p>
                <p className="text-2xl font-extrabold tabular-nums mt-0.5">
                  {stats.total}
                </p>
              </div>
              <Users className="w-7 h-7 text-cyan-300/80" />
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-emerald-700 uppercase">
                  परवानगी आहे (Access On)
                </p>
                <p className="text-2xl font-extrabold text-emerald-900 tabular-nums mt-0.5">
                  {stats.active}
                </p>
              </div>
              <UserCheck className="w-7 h-7 text-emerald-600" />
            </div>

            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-rose-700 uppercase">
                  परवानगी बंद / प्रलंबित
                </p>
                <p className="text-2xl font-extrabold text-rose-900 tabular-nums mt-0.5">
                  {stats.blocked}
                </p>
              </div>
              <UserX className="w-7 h-7 text-rose-600" />
            </div>
          </div>

          {/* Filter & Add Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="नाव, ईमेल किंवा युजरनेम शोधा..."
                  className="pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-[#dde6f2] focus:border-blue-500 focus:outline-none w-full sm:w-56"
                />
              </div>

              <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                {(
                  [
                    { key: 'all', label: `सर्व (${stats.total})` },
                    { key: 'active', label: `परवानगी (${stats.active})` },
                    { key: 'blocked', label: `बंद (${stats.blocked})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilterStatus(tab.key)}
                    className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                      filterStatus === tab.key
                        ? 'bg-[#dde6f2] text-slate-900 shadow-2xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {showAddForm ? 'फॉर्म बंद करा' : 'नवीन युजर जोडा'}
            </button>
          </div>

          {/* Collapsible Add User Form */}
          {showAddForm && (
            <form
              onSubmit={handleCreate}
              className="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
            >
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  पूर्ण नाव *
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="नाव"
                  className="w-full px-3 py-2 text-xs bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Gmail (ईमेल)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className="w-full px-3 py-2 text-xs bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  युजरनेम *
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="username"
                  className="w-full px-3 py-2 text-xs bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  पासवर्ड *
                </label>
                <input
                  type="text"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="पासवर्ड"
                  className="w-full px-3 py-2 text-xs bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={users.some((u) => u.role === 'admin') && role === 'admin' ? 'user' : role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="px-2.5 py-2 text-xs font-bold bg-[#dde6f2] border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="user">User</option>
                  {!users.some((u) => u.role === 'admin') && (
                    <option value="admin">Admin</option>
                  )}
                </select>
                <button
                  type="submit"
                  className="flex-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  जोडा
                </button>
              </div>
            </form>
          )}

          {/* Users Table */}
          <div className="rounded-2xl border border-slate-200 overflow-hidden">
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
                      प्रकार (Role)
                    </th>
                    <th className="px-3 py-3 text-center font-bold border-r border-slate-700">
                      प्रवेश (Access Control)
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
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        कोणताही युजर सापडला नाही.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const isSelf = u.id === session.userId;
                      return (
                        <tr
                          key={u.id}
                          className={`transition-colors ${
                            u.active ? 'bg-[#dde6f2] hover:bg-slate-50' : 'bg-rose-50/35 hover:bg-rose-50/60'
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
                              disabled={isSelf}
                              value={u.role}
                              onChange={(e) =>
                                onChangeRole(u.id, e.target.value as UserRole)
                              }
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold border border-slate-200 bg-[#dde6f2] ${
                                isSelf ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                              }`}
                            >
                              <option value="user">User</option>
                              <option value="admin">Admin</option>
                            </select>
                          </td>

                          <td className="px-3 py-2.5 text-center border-r border-slate-200">
                            {isSelf ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                                <CheckCircle2 className="w-3 h-3" /> True (Admin)
                              </span>
                            ) : (
                              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
                                <button
                                  type="button"
                                  onClick={() => !u.active && onSetActive(u.id, true)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                                    u.active
                                      ? 'bg-emerald-600 text-white shadow-2xs'
                                      : 'text-slate-500 hover:bg-emerald-50 hover:text-emerald-700'
                                  }`}
                                  title="युजर सक्रिय करा (True)"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  True
                                </button>
                                <button
                                  type="button"
                                  onClick={() => u.active && onSetActive(u.id, false)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                                    !u.active
                                      ? 'bg-rose-600 text-white shadow-2xs'
                                      : 'text-slate-500 hover:bg-rose-50 hover:text-rose-700'
                                  }`}
                                  title="युजर बंद करा (False)"
                                >
                                  <Ban className="w-3 h-3" />
                                  False
                                </button>
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-2.5 text-center border-r border-slate-200">
                            {u.role === 'admin' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800">
                                सर्व अधिकार
                              </span>
                            ) : (
                              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
                                <button
                                  type="button"
                                  onClick={() => !u.canEditAll && onSetCanEditAll(u.id, true)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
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
                                  onClick={() => u.canEditAll && onSetCanEditAll(u.id, false)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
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

                          <td className="px-3 py-2.5 border-r border-slate-200">
                            {editingPwId === u.id ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={newPw}
                                  onChange={(e) => setNewPw(e.target.value)}
                                  placeholder="नवीन पासवर्ड"
                                  className="px-2 py-1 text-xs border border-blue-400 rounded-lg w-24 focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!newPw.trim()) return;
                                    onUpdatePassword(u.id, newPw.trim());
                                    setEditingPwId(null);
                                    setNewPw('');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  सेव्ह
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPwId(u.id);
                                  setNewPw('');
                                }}
                                className="inline-flex items-center gap-1 text-blue-700 hover:underline font-semibold cursor-pointer"
                              >
                                <KeyRound className="w-3 h-3" /> बदला
                              </button>
                            )}
                          </td>

                          <td className="px-3 py-2.5 text-center">
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => onDeleteUser(u.id)}
                              className={`p-1.5 rounded-lg transition-colors ${
                                isSelf
                                  ? 'text-slate-300 cursor-not-allowed'
                                  : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer'
                              }`}
                              title="खाते हटवा"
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
      </div>
    </div>,
    document.body
  );
}
