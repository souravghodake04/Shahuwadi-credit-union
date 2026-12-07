import { useState } from 'react';
import {
  FileSpreadsheet,
  User,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  AlertCircle,
  CheckCircle2,
  UserPlus,
  KeyRound,
  ArrowLeft,
} from 'lucide-react';
import type { AppUser, AuthSession } from '../types/auth';

type AuthMode = 'login' | 'register' | 'forgot';

interface LoginScreenProps {
  users: AppUser[];
  onLogin: (session: AuthSession) => void;
  onRegister: (newUser: Omit<AppUser, 'id' | 'createdAt'>) => void;
  onResetPassword: (userId: string, newPassword: string) => void;
}

export function LoginScreen({
  users,
  onLogin,
  onRegister,
  onResetPassword,
}: LoginScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');

  // Login fields
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register fields
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Forgot password fields
  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError('');
    setSuccess('');
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const trimmedUser = username.trim().toLowerCase();
    const matched = users.find(
      (u) => u.username.toLowerCase() === trimmedUser && u.password === password
    );

    if (!matched) {
      setError('युजरनेम किंवा पासवर्ड चुकीचा आहे.');
      return;
    }

    if (!matched.active) {
      setError('हे खाते तात्पुरते बंद (Inactive) आहे.');
      return;
    }

    onLogin({
      userId: matched.id,
      username: matched.username,
      displayName: matched.displayName,
      role: matched.role,
    });
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const cleanName = regName.trim();
    const cleanUser = regUsername.trim().toLowerCase();
    if (!cleanName || !cleanUser) {
      setError('कृपया पूर्ण नाव आणि युजरनेम भरा.');
      return;
    }
    if (regPassword.length < 4) {
      setError('पासवर्ड किमान ४ अक्षरांचा असावा.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('दोन्ही पासवर्ड जुळत नाहीत. कृपया तपासा.');
      return;
    }
    if (users.some((u) => u.username.toLowerCase() === cleanUser)) {
      setError(`"${cleanUser}" हे युजरनेम आधीच वापरलेले आहे. कृपया दुसरे निवडा.`);
      return;
    }

    onRegister({
      displayName: cleanName,
      username: cleanUser,
      password: regPassword,
      role: 'user',
      active: true,
    });

    setUsername(cleanUser);
    setPassword('');
    setRegName('');
    setRegUsername('');
    setRegPassword('');
    setRegConfirmPassword('');
    setMode('login');
    setSuccess('खाते यशस्वीरित्या तयार झाले! आता लॉगिन करा.');
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const cleanUser = forgotUsername.trim().toLowerCase();
    const targetUser = users.find(
      (u) => u.username.toLowerCase() === cleanUser
    );

    if (!targetUser) {
      setError(`"${cleanUser}" हे खाते सापडले नाही.`);
      return;
    }
    if (forgotNewPassword.length < 4) {
      setError('नवीन पासवर्ड किमान ४ अक्षरांचा असावा.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setError('दोन्ही नवीन पासवर्ड जुळत नाहीत.');
      return;
    }

    onResetPassword(targetUser.id, forgotNewPassword);
    setUsername(cleanUser);
    setPassword('');
    setForgotUsername('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setMode('login');
    setSuccess('पासवर्ड यशस्वीरित्या बदलला! आता नवीन पासवर्डने लॉगिन करा.');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Subtle decorative glows */}
      <div className="pointer-events-none absolute -top-32 -right-32 w-96 h-96 rounded-full bg-blue-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-cyan-500/15 blur-3xl" />

      <div className="relative w-full max-w-[430px] animate-fade-slide-up">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center shadow-xl shadow-blue-600/30 ring-1 ring-white/25 mb-3">
            <FileSpreadsheet className="w-7 h-7 text-white" />
          </div>
          <h1 className="font-brand text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white via-sky-100 to-cyan-300 bg-clip-text text-transparent">
            शाहूवाडी पतसंस्था कपात
          </h1>
        </div>

        {/* Standard Auth Card */}
        <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/80 p-6 sm:p-8">
          {/* Card Heading */}
          <div className="mb-5">
            <h2 className="text-xl font-extrabold text-slate-900">
              {mode === 'login'
                ? 'लॉगिन करा (Sign In)'
                : mode === 'register'
                  ? 'नवीन नोंदणी (Register)'
                  : 'पासवर्ड रीसेट (Reset Password)'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {mode === 'login'
                ? 'पुढे जाण्यासाठी तुमचे युजरनेम आणि पासवर्ड टाका'
                : mode === 'register'
                  ? 'नवीन खाते तयार करण्यासाठी खालील माहिती भरा'
                  : 'युजरनेम टाकून नवीन पासवर्ड सेट करा'}
            </p>
          </div>

          {/* Alerts */}
          {success && (
            <div className="mb-4 flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{success}</span>
            </div>
          )}
          {error && (
            <div className="mb-4 flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* LOGIN FORM */}
          {mode === 'login' && (
            <>
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    युजरनेम (Username)
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="तुमचे युजरनेम टाका"
                      className="w-full pl-10 pr-4 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      पासवर्ड (Password)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotUsername(username);
                        switchMode('forgot');
                      }}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-10 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-slate-900 to-blue-800 hover:from-slate-800 hover:to-blue-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-blue-900/20 transition-all cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  लॉगिन करा
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-slate-600">
                नवीन खाते तयार करायचे आहे का?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                >
                  नोंदणी करा (Register)
                </button>
              </p>
            </>
          )}

          {/* REGISTRATION FORM */}
          {mode === 'register' && (
            <>
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    पूर्ण नाव (Full Name) *
                  </label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="उदा. संदीप पाटील"
                    className="w-full px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    युजरनेम (Username) *
                  </label>
                  <input
                    type="text"
                    required
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="उदा. sandeep"
                    className="w-full px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      पासवर्ड *
                    </label>
                    <div className="relative">
                      <input
                        type={showRegPassword ? 'text' : 'password'}
                        required
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="किमान ४ अक्षरे"
                        className="w-full pl-3.5 pr-9 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((p) => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showRegPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      पासवर्ड पुन्हा *
                    </label>
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="पासवर्ड तपासा"
                      className="w-full px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 transition-all cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  खाते नोंदवा (Register)
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-slate-600">
                आधीच खाते आहे का?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                >
                  लॉगिन करा (Sign In)
                </button>
              </p>
            </>
          )}

          {/* FORGOT PASSWORD FORM */}
          {mode === 'forgot' && (
            <>
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    युजरनेम (Username) *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={forgotUsername}
                      onChange={(e) => setForgotUsername(e.target.value)}
                      placeholder="तुमचे युजरनेम टाका"
                      className="w-full pl-10 pr-4 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    नवीन पासवर्ड *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showForgotPassword ? 'text' : 'password'}
                      required
                      value={forgotNewPassword}
                      onChange={(e) => setForgotNewPassword(e.target.value)}
                      placeholder="किमान ४ अक्षरे"
                      className="w-full pl-10 pr-10 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowForgotPassword((p) => !p)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showForgotPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    नवीन पासवर्ड पुन्हा टाका *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showForgotPassword ? 'text' : 'password'}
                      required
                      value={forgotConfirmPassword}
                      onChange={(e) => setForgotConfirmPassword(e.target.value)}
                      placeholder="नवीन पासवर्ड तपासा"
                      className="w-full pl-10 pr-4 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition-all cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  पासवर्ड रीसेट करा
                </button>
              </form>

              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  लॉगिनवर परत जा (Back to Sign In)
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
