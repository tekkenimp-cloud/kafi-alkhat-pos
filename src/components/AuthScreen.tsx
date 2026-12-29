import React, { useEffect, useState } from 'react';
import {
  Coffee,
  LogIn,
  UserPlus,
  Phone,
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Keyboard,
  Delete,
} from 'lucide-react';
import type { PublicUserAccount, UserAccount } from '../types/pos';
import { api } from '../lib/api';

interface AuthScreenProps {
  cafeName: string;
  onAuthenticated: (user: UserAccount) => void;
}

type ActiveField = 'loginPhone' | 'loginPin' | 'regPhone' | 'regPin' | 'regPinConfirm';

export const AuthScreen: React.FC<AuthScreenProps> = ({ cafeName, onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [publicUsers, setPublicUsers] = useState<PublicUserAccount[]>([]);

  // Login state
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [showLoginPin, setShowLoginPin] = useState(false);

  // Register worker state
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPin, setRegPin] = useState('');
  const [regPinConfirm, setRegPinConfirm] = useState('');
  const [showRegPin, setShowRegPin] = useState(false);

  // Optional mouse numeric keypad (in case any keyboard number key is broken!)
  const [showKeypad, setShowKeypad] = useState(false);
  const [activeField, setActiveField] = useState<ActiveField>('loginPin');

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api
      .listPublicUsers()
      .then((list) => setPublicUsers(list))
      .catch(() => {});
  }, []);

  const applyKeypadDigit = (digit: string) => {
    const append = (setter: React.Dispatch<React.SetStateAction<string>>) =>
      setter((prev) => (digit === 'BS' ? prev.slice(0, -1) : digit === 'CLR' ? '' : prev + digit));

    if (activeField === 'loginPhone') append(setLoginPhone);
    else if (activeField === 'loginPin') append(setLoginPin);
    else if (activeField === 'regPhone') append(setRegPhone);
    else if (activeField === 'regPin') append(setRegPin);
    else if (activeField === 'regPinConfirm') append(setRegPinConfirm);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!loginPhone.trim()) {
      setError('يرجى إدخال رقم الهاتف أو اختيار حسابك من القائمة');
      return;
    }
    if (!loginPin.trim()) {
      setError('يرجى إدخال الرمز السري');
      return;
    }
    setSubmitting(true);
    try {
      const user = await api.login(loginPhone.trim(), loginPin.trim());
      onAuthenticated(user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'فشل تسجيل الدخول');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!regName.trim() || regName.trim().length < 2) {
      setError('يرجى كتابة اسم العامل الكامل');
      return;
    }
    if (regPhone.replace(/[^\d]/g, '').length < 7) {
      setError('يرجى إدخال رقم هاتف صحيح (7 أرقام على الأقل)');
      return;
    }
    if (regPin.trim().length < 4) {
      setError('الرمز السري يجب أن يتكون من 4 أرقام أو أكثر');
      return;
    }
    if (regPin.trim() !== regPinConfirm.trim()) {
      setError('الرمز السري وتأكيد الرمز غير متطابقين');
      return;
    }
    setSubmitting(true);
    try {
      const user = await api.registerWorker({
        name: regName.trim(),
        phone: regPhone.trim(),
        pin: regPin.trim(),
      });
      if (!user.active) {
        setLoginPhone(user.phone || regPhone.trim());
        setRegName('');
        setRegPhone('');
        setRegPin('');
        setRegPinConfirm('');
        setMode('login');
        setActiveField('loginPin');
        setNotice('تم إرسال طلب إنشاء الحساب بنجاح — بانتظار موافقة وتفعيل مدير الكافي من الإعدادات');
        return;
      }
      onAuthenticated(user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء الحساب');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-screen flex items-center justify-center bg-gradient-to-br from-[#1A100B] via-[#2B1B12] to-[#110A07] p-4 overflow-y-auto">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-5 rounded-3xl overflow-hidden shadow-2xl border border-[#4A3528]/80 bg-[#231812] text-white">
        {/* Brand Side Panel — CLEAN & SECURE (Zero credentials displayed!) */}
        <div className="md:col-span-2 p-7 bg-gradient-to-b from-[#2D1D14] via-[#21150F] to-[#150D09] border-b md:border-b-0 md:border-l border-white/10 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#E8A555] to-[#A45C17] flex items-center justify-center shadow-xl shadow-[#C87D2F]/30">
              <Coffee className="w-9 h-9 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-black text-[#F4B860]">{cafeName}</h1>
              <p className="text-sm text-[#E5D1B8]/85 mt-1 font-semibold">
                منظومة المبيعات والكاشير الذكية
              </p>
            </div>
            <div className="space-y-2.5 pt-2 text-xs text-[#E5D1B8]/90">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>الدخول بحسابك الشخصي إجباري قبل استخدام شاشة المبيع.</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#F4B860] shrink-0 mt-0.5" />
                <span>حساب العامل يتيح له شاشة المبيع والحركة والاسترجاع وتسجيل كل عملية باسمه.</span>
              </div>
              <div className="flex items-start gap-2">
                <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>تقفيلة اليوم، الأرباح، والصلاحيات محمية لحساب المدير فقط.</span>
              </div>
            </div>
          </div>

          {/* On-Screen Numeric Keypad Toggle (Helpful when any keyboard number key isn't working!) */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowKeypad((v) => !v)}
              className={`w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-extrabold border transition ${
                showKeypad
                  ? 'bg-[#C87D2F] text-white border-[#C87D2F]'
                  : 'bg-white/5 hover:bg-white/10 text-[#E5D1B8] border-white/15'
              }`}
            >
              <Keyboard className="w-4 h-4" />
              <span>{showKeypad ? 'إخفاء لوحة الأرقام بالماوس' : 'إظهار لوحة أرقام بالماوس (0–9)'}</span>
            </button>

            {showKeypad && (
              <div className="grid grid-cols-3 gap-1.5 pt-1" dir="ltr">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyKeypadDigit(d)}
                    className="h-10 rounded-xl bg-white/10 hover:bg-[#C87D2F] text-base font-black transition active:scale-95"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyKeypadDigit('CLR')}
                  className="h-10 rounded-xl bg-red-500/20 hover:bg-red-500/40 text-xs font-extrabold"
                >
                  مسح
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyKeypadDigit('0')}
                  className="h-10 rounded-xl bg-white/10 hover:bg-[#C87D2F] text-base font-black transition active:scale-95"
                >
                  0
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyKeypadDigit('BS')}
                  className="h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                >
                  <Delete className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Auth Form Side */}
        <div className="md:col-span-3 p-7 flex flex-col justify-center space-y-5 bg-[#FAF6F0] dark:bg-[#1E140F] text-[#1C130E] dark:text-white">
          {/* Switch Tabs: Login vs Create Account */}
          <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[#EAE0D2] dark:bg-[#120B08]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setActiveField('loginPin');
                setError('');
              }}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-black transition ${
                mode === 'login'
                  ? 'bg-[#2D1D14] text-white dark:bg-[#C87D2F] shadow-md'
                  : 'text-[#5C3418] dark:text-[#D3B08A] hover:text-[#1C130E]'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>تسجيل الدخول</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setActiveField('regPhone');
                setError('');
              }}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-black transition ${
                mode === 'register'
                  ? 'bg-[#C87D2F] text-white shadow-md'
                  : 'text-[#5C3418] dark:text-[#D3B08A] hover:text-[#1C130E]'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>إنشاء حساب عامل</span>
            </button>
          </div>

          {notice && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-extrabold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-extrabold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              {/* Quick-pick registered accounts (names only — no PINs ever!) */}
              {publicUsers.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-extrabold text-[#5C3418] dark:text-[#D3B08A]">
                    اختيار سريع للحساب (أو اكتب رقم هاتفك مباشرة):
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pb-1">
                    {publicUsers.map((u) => {
                      const selected =
                        loginPhone.replace(/[^\d]/g, '') === u.phone.replace(/[^\d]/g, '') && u.phone !== '';
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            setLoginPhone(u.phone);
                            setActiveField('loginPin');
                            setError('');
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                            selected
                              ? 'bg-[#C87D2F] text-white border-[#C87D2F] shadow'
                              : 'bg-white dark:bg-[#2A1D16] border-[#D3B08A] dark:border-[#4A3528] hover:border-[#C87D2F]'
                          }`}
                        >
                          <span>{u.role === 'admin' ? '👑' : '👤'}</span>
                          <span>{u.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-[#2D1D14] dark:text-[#F2E8DA]">
                  رقم الهاتف
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8F4E17]" />
                  <input
                    type="tel"
                    value={loginPhone}
                    onFocus={() => setActiveField('loginPhone')}
                    onChange={(e) => setLoginPhone(e.target.value)}
                    placeholder="أدخل رقم الهاتف"
                    autoFocus
                    dir="ltr"
                    className="w-full pr-10 pl-4 py-3 rounded-xl bg-white dark:bg-[#140D09] border border-[#D3B08A] dark:border-[#4A3528] text-right font-extrabold tabular-nums text-base focus:outline-none focus:ring-2 focus:ring-[#C87D2F]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-[#2D1D14] dark:text-[#F2E8DA]">
                  الرمز السري (PIN)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8F4E17]" />
                  <input
                    type={showLoginPin ? 'text' : 'password'}
                    value={loginPin}
                    onFocus={() => setActiveField('loginPin')}
                    onChange={(e) => setLoginPin(e.target.value)}
                    placeholder="أدخل رمزك السري"
                    dir="ltr"
                    className="w-full pr-10 pl-10 py-3 rounded-xl bg-white dark:bg-[#140D09] border border-[#D3B08A] dark:border-[#4A3528] text-right font-black tracking-widest text-base focus:outline-none focus:ring-2 focus:ring-[#C87D2F]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPin(!showLoginPin)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8F4E17] hover:text-[#2D1D14]"
                  >
                    {showLoginPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-gradient-to-l from-[#C87D2F] to-[#A45C17] hover:from-[#B06620] hover:to-[#8F4E17] text-white font-black text-base shadow-lg shadow-[#C87D2F]/30 transition disabled:opacity-50"
              >
                <LogIn className="w-5 h-5" />
                <span>{submitting ? 'جاري التحقق...' : 'دخول إلى المنظومة'}</span>
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setActiveField('regPhone');
                    setError('');
                  }}
                  className="text-xs font-extrabold text-[#B06620] hover:underline"
                >
                  عامل جديد وليس لديك حساب؟ اضغط هنا لإنشاء حساب برقم هاتفك
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 text-xs font-bold">
                سيتم إنشاء حساب بصلاحية <strong>عامل كاشير</strong> حسب الصلاحيات التي يحددها مدير الكافي.
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1">اسم العامل الكامل *</label>
                <div className="relative">
                  <User className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8F4E17]" />
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="مثال: محمد سالم"
                    autoFocus
                    className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-white dark:bg-[#140D09] border border-[#D3B08A] dark:border-[#4A3528] text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#C87D2F]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1">رقم الهاتف *</label>
                <div className="relative">
                  <Phone className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8F4E17]" />
                  <input
                    type="tel"
                    value={regPhone}
                    onFocus={() => setActiveField('regPhone')}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="091XXXXXXX"
                    dir="ltr"
                    className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-white dark:bg-[#140D09] border border-[#D3B08A] dark:border-[#4A3528] text-right font-extrabold tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-[#C87D2F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold mb-1">الرمز السري (4 أرقام أو أكثر) *</label>
                  <div className="relative">
                    <input
                      type={showRegPin ? 'text' : 'password'}
                      value={regPin}
                      onFocus={() => setActiveField('regPin')}
                      onChange={(e) => setRegPin(e.target.value)}
                      placeholder="••••"
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#140D09] border border-[#D3B08A] dark:border-[#4A3528] text-right font-black text-sm focus:outline-none focus:ring-2 focus:ring-[#C87D2F]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPin(!showRegPin)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8F4E17]"
                    >
                      {showRegPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold mb-1">تأكيد الرمز السري *</label>
                  <input
                    type={showRegPin ? 'text' : 'password'}
                    value={regPinConfirm}
                    onFocus={() => setActiveField('regPinConfirm')}
                    onChange={(e) => setRegPinConfirm(e.target.value)}
                    placeholder="••••"
                    dir="ltr"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#140D09] border border-[#D3B08A] dark:border-[#4A3528] text-right font-black text-sm focus:outline-none focus:ring-2 focus:ring-[#C87D2F]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-base shadow-lg shadow-emerald-600/25 transition disabled:opacity-50"
              >
                <UserPlus className="w-5 h-5" />
                <span>{submitting ? 'جاري إنشاء الحساب...' : 'إنشاء الحساب والدخول للكاشير'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
