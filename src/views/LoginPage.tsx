import React, { useState } from 'react';
import { useAmbulance } from '../context/AmbulanceContext';
import { ArrowRight, Lock, Mail, ShieldCheck, Stethoscope } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { loginStaff, authError } = useAmbulance();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setIsSubmitting(true);
    try {
      await loginStaff(email, password);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Sign-in failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090d19] flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/3 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/3 w-96 h-96 bg-emerald-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-slate-900/90 border border-slate-800/90 rounded-2xl p-8 shadow-2xl space-y-6 backdrop-blur-xl relative z-10">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/40 text-blue-400 mb-2">
            <Stethoscope className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">Staff Sign In</h1>
          <p className="text-xs text-slate-400">Use an account provisioned by your Firebase administrator.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label htmlFor="staff-email" className="text-slate-300 font-semibold block">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                id="staff-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@hospital.org"
                className="w-full bg-slate-950/80 text-slate-100 border border-slate-700/80 rounded-xl pl-9 pr-4 py-2.5 text-xs focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="staff-password" className="text-slate-300 font-semibold block">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                id="staff-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full bg-slate-950/80 text-slate-100 border border-slate-700/80 rounded-xl pl-9 pr-4 py-2.5 text-xs focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {(formError || authError) && (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-red-300">
              {formError || authError}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-900/40 mt-2"
          >
            <span>{isSubmitting ? 'Signing in…' : 'Sign in to telemetry portal'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="border-t border-slate-800 pt-4 flex items-center justify-center gap-2 text-[10px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>Access is checked using a trusted Firebase role claim.</span>
        </div>
      </div>
    </div>
  );
};
