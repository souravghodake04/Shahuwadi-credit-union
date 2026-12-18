import { useState } from 'react';
import {
  ShieldCheck,
  UserPlus,
  Users,
  KeyRound,
  Trash2,
  CheckCircle2,
  XCircle,
  UserCheck,
} from 'lucide-react';
import type { AppUser, AuthSession, UserRole } from '../types/auth';

interface AdminPanelViewProps {
  session: AuthSession;
  users: AppUser[];
  onAddUser: (user: Omit<AppUser, 'id' | 'createdAt'>) => void;
  onToggleActive: (userId: string) => void;
  onUpdatePassword: (userId: string, newPassword: string) => void;
  onDeleteUser: (userId: string) => void;
  onNotify: (text: string, type?: 'success' | 'error') => void;
}

export function AdminPanelView({
  session,
  users,
  onAddUser,
  onToggleActive,
  onUpdatePassword,
  onDeleteUser,
  onNotify,
}: AdminPanelViewProps) {
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('user');
  const [editingPasswordId, setEditingPasswordId] = useState<string | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');

  const adminCount = users.filter((u) => u.role === 'admin').length;
  const userCount = users.filter((u) => u.role === 'user').length;
  const activeCount = users.filter((u) => u.active).length;

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = username.trim().toLowerCase();
    const cleanName = displayName.trim();
    if (!cleanUsername || !cleanName || !password.trim()) return;

    if (users.some((u) => u.username.toLowerCase() === cleanUsername)) {
      onNotify(`"${cleanUsername}" हे युजरनेम आधीच अस्तित्वात आहे!`, 'error');
      return;
    }

    onAddUser({
      displayName: cleanName,
      username: cleanUsername,
      password: password.trim(),
      role,
      active: true,
    });

    setDisplayName('');
    setUsername('');
    setPassword('');
    setRole('user');
  };

  return (
    <div className="animate-fade-slide-up space-y-6">
      {/* Top Overview */}
      <div className="bg-[#dde6f2]/95 backdrop-blur-xs rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-md shadow-slate-200/40">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-2xl bg-gradient-to-br from-slate-900 to-blue-900 text-white shadow-lg shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                अ‍ॅडमिन पॅनेल (Admin Control Panel)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                येथून तुम्ही नवीन युजर व अ‍ॅडमिन खाती तयार करू शकता, पासवर्ड बदलू शकता आणि प्रवेश नियंत्रित करू शकता
              </p>
            </div>
          </div>

          <span className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-2 self-start md:self-auto">
            <UserCheck className="w-4 h-4" />
            लॉगिन: {session.displayName}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-slate-900 text-white">
            <p className="text-[11px] font-semibold text-cyan-300 uppercase">
              एकूण अ‍ॅडमिन (Admins)
            </p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{adminCount}</p>
            <p className="mt-1 text-[11px] text-slate-300">पूर्ण अधिकार (Edit, Delete, Reset, Users)</p>
          </div>

          <div className="p-4 rounded-2xl bg-blue-50/80 border border-blue-100">
            <p className="text-[11px] font-semibold text-blue-700 uppercase">
              एकूण युजर्स (Users)
            </p>
            <p className="mt-1 text-2xl font-extrabold text-blue-950 tabular-nums">
              {userCount}
            </p>
            <p className="mt-1 text-[11px] text-blue-700">
              डेटा भरणे, पाहणे व PDF डाउनलोड अधिकार
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-100">
            <p className="text-[11px] font-semibold text-emerald-700 uppercase">
              सक्रिय खाती (Active Accounts)
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-950 tabular-nums">
              {activeCount} / {users.length}
            </p>
            <p className="mt-1 text-[11px] text-emerald-700">
              लॉगिनसाठी उपलब्ध खाती
            </p>
          </div>
        </div>
      </div>

      {/* Add New User Form */}
      <div className="bg-[#dde6f2] rounded-2xl border border-slate-200/90 p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-4">
          <UserPlus className="w-4 h-4 text-blue-600" />
          नवीन अ‍ॅडमिन / युजर खाते तयार करा
        </h3>

        <form
          onSubmit={handleCreateUser}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              पूर्ण नाव *
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="उदा. राजेश पाटील"
              className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:bg-[#dde6f2] focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              युजरनेम (Username) *
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="उदा. rajesh"
              className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:bg-[#dde6f2] focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              पासवर्ड (Password) *
            </label>
            <input
              type="text"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="किमान ४ अक्षरे"
              className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:bg-[#dde6f2] focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              भूमिका (Role)
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:bg-[#dde6f2] focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="user">युजर (User)</option>
              <option value="admin">अ‍ॅडमिन (Admin)</option>
            </select>
          </div>

          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-500 hover:to-blue-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer h-[34px]"
          >
            <UserPlus className="w-4 h-4" />
            खाते जोडा
          </button>
        </form>
      </div>

      {/* Users List Table */}
      <div className="bg-[#dde6f2] rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            <h3 className="font-bold text-slate-900 text-sm">
              नोंदणीकृत अ‍ॅडमिन व युजर खाती ({users.length})
            </h3>
          </div>
        </div>

        <div className="tally-scroll overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="px-4 py-3 text-left font-bold border-r border-slate-700">
                  नाव
                </th>
                <th className="px-4 py-3 text-left font-bold border-r border-slate-700">
                  युजरनेम
                </th>
                <th className="px-4 py-3 text-center font-bold border-r border-slate-700">
                  भूमिका (Role)
                </th>
                <th className="px-4 py-3 text-center font-bold border-r border-slate-700">
                  स्थिती
                </th>
                <th className="px-4 py-3 text-left font-bold border-r border-slate-700">
                  पासवर्ड बदला
                </th>
                <th className="px-4 py-3 text-center font-bold">कृती</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {users.map((u) => {
                const isCurrentUser = u.id === session.userId;
                const isEditingPw = editingPasswordId === u.id;

                return (
                  <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-bold text-slate-900 border-r border-slate-200">
                      {u.displayName}
                      {isCurrentUser && (
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                          तुम्ही
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700 border-r border-slate-200">
                      {u.username}
                    </td>
                    <td className="px-4 py-3 text-center border-r border-slate-200">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          u.role === 'admin'
                            ? 'bg-slate-900 text-white'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {u.role === 'admin' ? 'Admin' : 'User'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center border-r border-slate-200">
                      <button
                        type="button"
                        disabled={isCurrentUser}
                        onClick={() => onToggleActive(u.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                          isCurrentUser ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                        } ${
                          u.active
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                        }`}
                      >
                        {u.active ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" /> सक्रिय
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3" /> बंद
                          </>
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3 border-r border-slate-200">
                      {isEditingPw ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={newPasswordInput}
                            onChange={(e) => setNewPasswordInput(e.target.value)}
                            placeholder="नवीन पासवर्ड"
                            className="px-2.5 py-1 text-xs border border-blue-400 rounded-lg focus:outline-none w-32"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!newPasswordInput.trim()) return;
                              onUpdatePassword(u.id, newPasswordInput.trim());
                              setEditingPasswordId(null);
                              setNewPasswordInput('');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            सेव्ह
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPasswordId(null);
                              setNewPasswordInput('');
                            }}
                            className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-semibold cursor-pointer"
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
                          className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 font-semibold cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          पासवर्ड बदला
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        disabled={isCurrentUser}
                        onClick={() => onDeleteUser(u.id)}
                        title={
                          isCurrentUser
                            ? 'सक्रिय अ‍ॅडमिन खाते हटवता येत नाही'
                            : 'खाते हटवा'
                        }
                        className={`p-1.5 rounded-lg transition-colors ${
                          isCurrentUser
                            ? 'text-slate-300 cursor-not-allowed'
                            : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer'
                        }`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
