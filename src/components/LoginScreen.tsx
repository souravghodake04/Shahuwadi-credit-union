import { useEffect, useMemo, useState } from 'react';
import {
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
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../firebase';
import type { AppUser, AuthSession, UserRole } from '../types/auth';

type AuthMode = 'login' | 'register' | 'forgot';

interface LoginScreenProps {
  users: AppUser[];
  skipSplash?: boolean;
  onLogin: (session: AuthSession) => void;
  onRegister: (newUser: Omit<AppUser, 'id' | 'createdAt'>) => void;
  onResetPassword: (userId: string, newPassword: string) => void;
}

export function LoginScreen({
  users,
  skipSplash = false,
  onLogin,
  onRegister,
  onResetPassword,
}: LoginScreenProps) {
  const [showSplash, setShowSplash] = useState(() => !skipSplash);
  const [splashFading, setSplashFading] = useState(false);

  useEffect(() => {
    if (skipSplash) return;
    const fadeTimer = window.setTimeout(() => setSplashFading(true), 2100);
    const hideTimer = window.setTimeout(() => setShowSplash(false), 2450);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [skipSplash]);
  const [mode, setMode] = useState<AuthMode>('login');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Register fields
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regRole, setRegRole] = useState<UserRole>('user');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Forgot password fields
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const findUser = (query: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return (
      users.find(
        (u) =>
          u.username.toLowerCase() === q ||
          (u.email && u.email.toLowerCase() === q)
      ) ?? null
    );
  };

  const detectedLoginUser = useMemo(
    () => findUser(identifier),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [identifier, users]
  );

  const detectedForgotUser = useMemo(
    () => findUser(forgotIdentifier),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [forgotIdentifier, users]
  );

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError('');
    setSuccess('');
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const q = identifier.trim().toLowerCase();
    const matched = users.find(
      (u) =>
        (u.username.toLowerCase() === q ||
          (u.email && u.email.toLowerCase() === q)) &&
        u.password === password
    );

    if (!matched) {
      setError('ईमेल/युजरनेम किंवा पासवर्ड चुकीचा आहे.');
      return;
    }

    if (!matched.active) {
      setError('तुमच्या खात्याला अद्याप अ‍ॅडमिनची परवानगी (Access) मिळालेली नाही.');
      return;
    }

    onLogin({
      userId: matched.id,
      username: matched.username,
      email: matched.email,
      displayName: matched.displayName,
      role: matched.role,
    });
  };

  const handleGoogleLogin = async () => {
    setError('');
    setSuccess('');

    if (!isFirebaseConfigured || !auth) {
      setError('Google लॉगिनसाठी Firebase कॉन्फिगरेशन उपलब्ध नाही.');
      return;
    }

    setGoogleLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const fbUser = result.user;
      const email = (fbUser.email ?? '').toLowerCase();
      const existing = users.find(
        (u) => u.email && u.email.toLowerCase() === email
      );

      if (existing && !existing.active) {
        setError('तुमचे खाते अ‍ॅडमिनने बंद (False) केले आहे.');
        return;
      }

      if (!existing) {
        const autoUsername = email.split('@')[0] || `user_${Date.now()}`;
        const autoDisplayName = fbUser.displayName ?? autoUsername;
        onRegister({
          displayName: autoDisplayName,
          username: autoUsername,
          email: fbUser.email ?? undefined,
          password: Math.random().toString(36).slice(2, 10),
          role: 'user',
          active: true,
        });
        onLogin({
          userId: fbUser.uid,
          username: autoUsername,
          email: fbUser.email ?? undefined,
          displayName: autoDisplayName,
          role: 'user',
        });
        return;
      }

      onLogin({
        userId: existing.id,
        username: existing.username,
        email: fbUser.email ?? existing.email,
        displayName: existing.displayName,
        role: existing.role,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setError('Google लॉगिन विंडो बंद केली गेली.');
      } else if (
        msg.includes('operation-not-allowed') ||
        msg.includes('configuration-not-found')
      ) {
        setError(
          'Firebase मध्ये Google Sign-In सुरू नाही — कृपया वर ईमेल आणि पासवर्डने लॉगिन करा.'
        );
      } else {
        setError(`Gmail लॉगिन त्रुटी: ${msg}`);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const cleanName = regName.trim();
    const cleanUser = regUsername.trim().toLowerCase();
    const cleanEmail = regEmail.trim().toLowerCase();
    if (!cleanName || !cleanUser || !cleanEmail) {
      setError('कृपया सर्व आवश्यक माहिती भरा.');
      return;
    }
    if (regPassword.length < 4) {
      setError('पासवर्ड किमान ४ अक्षरांचा असावा.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('दोन्ही पासवर्ड जुळत नाहीत.');
      return;
    }
    if (users.some((u) => u.username.toLowerCase() === cleanUser)) {
      setError(`"${cleanUser}" हे युजरनेम आधीच वापरलेले आहे.`);
      return;
    }
    if (users.some((u) => u.email && u.email.toLowerCase() === cleanEmail)) {
      setError(`"${cleanEmail}" हा ईमेल आधीच नोंदणीकृत आहे.`);
      return;
    }

    onRegister({
      displayName: cleanName,
      username: cleanUser,
      email: cleanEmail,
      password: regPassword,
      role: regRole,
      active: true,
    });

    setIdentifier(cleanEmail);
    setPassword('');
    setRegName('');
    setRegUsername('');
    setRegEmail('');
    setRegRole('user');
    setRegPassword('');
    setRegConfirmPassword('');
    setMode('login');
    setSuccess('खाते तयार झाले! आता तुम्ही थेट लॉगिन करू शकता.');
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const q = forgotIdentifier.trim().toLowerCase();
    const targetUser = users.find(
      (u) =>
        u.username.toLowerCase() === q ||
        (u.email && u.email.toLowerCase() === q)
    );

    if (!targetUser) {
      setError(`"${q}" हे खाते सापडले नाही.`);
      return;
    }
    if (forgotNewPassword.length < 4) {
      setError('नवीन पासवर्ड किमान ४ अक्षरांचा असावा.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setError('दोन्ही पासवर्ड जुळत नाहीत.');
      return;
    }

    onResetPassword(targetUser.id, forgotNewPassword);
    setIdentifier(targetUser.email || targetUser.username);
    setPassword('');
    setForgotIdentifier('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setMode('login');
    setSuccess('पासवर्ड बदलला! आता नवीन पासवर्डने लॉगिन करा.');
  };

  const renderRoleBadge = (user: AppUser | null) => {
    if (!user) return null;
    const isAdm = user.role === 'admin';
    return (
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
          isAdm ? 'bg-slate-900 text-amber-300' : 'bg-blue-100 text-blue-800'
        }`}
      >
        {isAdm ? (
          <ShieldCheck className="w-3 h-3" />
        ) : (
          <User className="w-3 h-3" />
        )}
        {isAdm ? 'Admin' : 'User'}
      </span>
    );
  };

  if (showSplash) {
    return (
      <div
        onClick={() => setShowSplash(false)}
        className={`min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 flex flex-col items-center justify-center p-6 relative overflow-hidden cursor-pointer select-none transition-opacity duration-300 ${
          splashFading ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="pointer-events-none absolute -top-32 -right-32 w-96 h-96 rounded-full bg-amber-500/15 blur-3xl animate-pulse" />
        <div className="pointer-events-none absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-cyan-500/15 blur-3xl animate-pulse" />

        <div className="relative flex flex-col items-center text-center max-w-md">
          {/* Glowing Aura + Portrait Frame */}
          <div className="relative animate-splash-portrait">
            <div className="absolute -inset-4 rounded-3xl bg-gradient-to-tr from-amber-500/45 via-orange-400/25 to-cyan-400/35 blur-2xl animate-pulse" />
            <div className="relative w-64 h-80 sm:w-72 sm:h-96 md:w-80 md:h-[420px] max-h-[62vh] rounded-3xl overflow-hidden shadow-2xl shadow-amber-500/25 ring-2 ring-amber-400/75 bg-white">
              <img
                src="/shahu-maharaj-login.jpg"
                alt="राजर्षी शाहू महाराज"
                className="w-full h-full object-cover object-top"
              />
            </div>
          </div>

          {/* Title Below Photo */}
          <div className="mt-7 animate-splash-title">
            <h1 className="font-brand text-3xl sm:text-4xl font-extrabold tracking-tight bg-gradient-to-r from-amber-200 via-white to-cyan-300 bg-clip-text text-transparent drop-shadow-sm">
              शाहूवाडी पतसंस्था कपात
            </h1>
            <div className="mt-4 w-48 sm:w-56 h-1 mx-auto rounded-full bg-white/15 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-400 to-cyan-400 animate-splash-progress" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-36 -right-36 w-96 h-96 rounded-full bg-blue-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-36 -left-36 w-96 h-96 rounded-full bg-cyan-500/10 blur-3xl" />

      <div className="relative w-full max-w-[410px] animate-fade-slide-up">
        {/* Clean Brand Header */}
        <div className="text-center mb-6">
          <div className="w-24 h-28 sm:w-28 sm:h-32 mx-auto rounded-2xl overflow-hidden shadow-xl shadow-amber-500/25 ring-2 ring-amber-400/60 mb-3.5 bg-white">
            <img
              src="/shahu-maharaj-login.jpg"
              alt="राजर्षी शाहू महाराज"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <h1 className="font-brand text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white via-sky-100 to-cyan-300 bg-clip-text text-transparent">
            शाहूवाडी पतसंस्था कपात
          </h1>
        </div>

        {/* Clean Professional Card */}
        <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/80 p-6 sm:p-8">
          <div className="mb-5">
            <h2 className="text-lg font-extrabold text-slate-900">
              {mode === 'login'
                ? 'लॉगिन करा'
                : mode === 'register'
                  ? 'नवीन खाते नोंदवा'
                  : 'पासवर्ड बदला'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {mode === 'login'
                ? 'तुमचा ईमेल (Gmail) किंवा युजरनेम टाका'
                : mode === 'register'
                  ? 'खालील सोपी माहिती भरून खाते सुरू करा'
                  : 'खात्याचा ईमेल किंवा युजरनेम टाका'}
            </p>
          </div>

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

          {/* LOGIN */}
          {mode === 'login' && (
            <>
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      ईमेल (Gmail) किंवा युजरनेम
                    </label>
                    {renderRoleBadge(detectedLoginUser)}
                  </div>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="name@gmail.com"
                      className="w-full pl-10 pr-4 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      पासवर्ड
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotIdentifier(identifier);
                        switchMode('forgot');
                      }}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                    >
                      पासवर्ड विसरलात?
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
                      className="w-full pl-10 pr-10 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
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
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-slate-900 to-blue-800 hover:from-slate-800 hover:to-blue-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-blue-900/15 transition-all cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  लॉगिन करा
                </button>
              </form>

              <div className="my-4 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200" />
                <span className="text-[11px] font-medium text-slate-400">किंवा</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              <button
                type="button"
                disabled={googleLoading}
                onClick={() => void handleGoogleLogin()}
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12S6.7 21.6 12 21.6c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z"
                  />
                </svg>
                {googleLoading ? 'जोडत आहे...' : 'Gmail ने लॉगिन करा'}
              </button>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  नवीन आहात?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    नोंदणी करा
                  </button>
                </span>

                <div className="flex items-center gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setIdentifier('admin@gmail.com');
                      setPassword('admin123');
                      setError('');
                    }}
                    className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                    title="admin@gmail.com / admin123"
                  >
                    Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIdentifier('user@gmail.com');
                      setPassword('user123');
                      setError('');
                    }}
                    className="px-2 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold cursor-pointer"
                    title="user@gmail.com / user123"
                  >
                    User
                  </button>
                </div>
              </div>
            </>
          )}

          {/* REGISTER */}
          {mode === 'register' && (
            <>
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    पूर्ण नाव *
                  </label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="तुमचे पूर्ण नाव"
                    className="w-full px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Gmail (ईमेल) *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="name@gmail.com"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      युजरनेम *
                    </label>
                    <input
                      type="text"
                      required
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="sandeep"
                      className="w-full px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      खाते प्रकार
                    </label>
                    <select
                      value={regRole}
                      onChange={(e) => setRegRole(e.target.value as UserRole)}
                      className="w-full px-3 py-2.5 text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="user">User</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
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
                        placeholder="••••"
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
                      placeholder="••••"
                      className="w-full px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-blue-600/20 transition-all cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  नोंदणी पूर्ण करा
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-slate-600">
                आधीच खाते आहे?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-bold text-blue-600 hover:underline cursor-pointer"
                >
                  लॉगिन करा
                </button>
              </p>
            </>
          )}

          {/* FORGOT PASSWORD */}
          {mode === 'forgot' && (
            <>
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      ईमेल (Gmail) किंवा युजरनेम *
                    </label>
                    {renderRoleBadge(detectedForgotUser)}
                  </div>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={forgotIdentifier}
                      onChange={(e) => setForgotIdentifier(e.target.value)}
                      placeholder="name@gmail.com"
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
                      placeholder="पासवर्ड तपासा"
                      className="w-full pl-10 pr-4 py-2.5 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 transition-all cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  पासवर्ड बदला
                </button>
              </form>

              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  लॉगिनवर परत जा
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
