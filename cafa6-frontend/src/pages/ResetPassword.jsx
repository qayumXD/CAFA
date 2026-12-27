// src/pages/ResetPassword.jsx
import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { Lock, ArrowRight, AlertCircle } from 'lucide-react';
import backendApi from '../services/api';
import AuthSplitLayout from '../components/layout/AuthSplitLayout';

const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';

  // null = loading, false = invalid, true = valid. No token means invalid right away.
  const [valid, setValid] = useState(token ? null : false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Simple strength indicator (just length for demo)
  const passwordStrength = newPassword.length >= 8 ? 'strong' : 'weak';

  useEffect(() => {
    const verify = async () => {
      try {
        const resp = await backendApi.verifyResetToken(token);
        if (resp.data && resp.data.valid) {
          setValid(true);
        } else {
          setValid(false);
        }
      } catch {
        setValid(false);
      }
    };
    if (token) verify();
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await backendApi.resetPassword({ token, new_password: newPassword, confirm_password: confirmPassword });
      // toast simulation
      alert('Password updated successfully!');
      setTimeout(() => navigate('/login'), 3000);
    } catch (e) {
      setError(e.response?.data?.msg || e.response?.data?.message || 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  };

  if (valid === null) {
    return (
      <AuthSplitLayout>
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <div className="w-10 h-10 border-4 border-[#DDF3EE] border-t-[#0E8B7C] rounded-full animate-spin mb-4" />
          <p className="text-sm font-medium text-[#5B6F7A]">Loading...</p>
        </div>
      </AuthSplitLayout>
    );
  }

  if (!valid) {
    return (
      <AuthSplitLayout>
        <div>
          <p className="helix-eyebrow">SECURE RESEARCH WORKSPACE</p>
          <h2 className="font-serif text-[32px] font-medium text-[#0B2533] tracking-tight leading-tight mt-2">
            Invalid Reset Link
          </h2>
          <div className="p-4 bg-[#FFF1F2] border border-[#FECDD3] rounded-xl text-[#BE123C] text-sm mt-6 mb-6 flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <p>This reset link is invalid or has expired</p>
          </div>
          <button
            onClick={() => navigate('/forgot-password')}
            className="w-full h-12 px-5 bg-[#0E8B7C] hover:bg-[#0B7A6D] text-white rounded-2xl font-semibold text-sm shadow-[0_10px_24px_rgba(14,139,124,0.26)] transition-all flex items-center justify-between group"
          >
            <span>Request New Reset Link</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout>
      <div>
        <p className="helix-eyebrow">SECURE RESEARCH WORKSPACE</p>
        <h2 className="font-serif text-[32px] font-medium text-[#0B2533] tracking-tight leading-tight mt-2">
          Set New Password
        </h2>
        <p className="text-sm text-[#5B6F7A] mt-1.5">
          Choose a strong password for your HelixScope account.
        </p>

        {/* Segmented pill switch */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#EFF4F4] border border-[#E1E9EA] mt-7 mb-6">
          <Link
            to="/login"
            className="py-2.5 text-center text-sm font-medium rounded-lg text-[#5B6F7A] hover:text-[#0B2533] transition-colors"
          >
            Sign in
          </Link>
          <Link
            to="/register"
            className="py-2.5 text-center text-sm font-medium rounded-lg text-[#5B6F7A] hover:text-[#0B2533] transition-colors"
          >
            Create account
          </Link>
        </div>

        {error && (
          <div className="p-3.5 bg-[#FFF1F2] border border-[#FECDD3] rounded-xl flex items-start text-[#BE123C] text-sm mb-5">
            <AlertCircle className="w-5 h-5 mr-2.5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0B2533]">New Password</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Lock className="w-4 h-4 text-[#8FA7B3]" />
              </div>
              <input
                type="password"
                className="w-full h-12 pl-10 pr-4 bg-white border border-[#DCE5E6] rounded-xl text-sm text-[#0B2533] placeholder-[#8FA7B3] focus:outline-none focus:ring-2 focus:ring-[#0E8B7C]/20 focus:border-[#0E8B7C] transition-all"
                placeholder="Minimum 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <p className="text-xs text-[#5B6F7A]">
              Strength:{' '}
              <span
                className={
                  passwordStrength === 'strong'
                    ? 'font-semibold text-[#0F9F6E]'
                    : 'font-semibold text-[#D99A3D]'
                }
              >
                {passwordStrength}
              </span>
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0B2533]">Confirm Password</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Lock className="w-4 h-4 text-[#8FA7B3]" />
              </div>
              <input
                type="password"
                className="w-full h-12 pl-10 pr-4 bg-white border border-[#DCE5E6] rounded-xl text-sm text-[#0B2533] placeholder-[#8FA7B3] focus:outline-none focus:ring-2 focus:ring-[#0E8B7C]/20 focus:border-[#0E8B7C] transition-all"
                placeholder="Confirm your new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 px-5 bg-[#0E8B7C] hover:bg-[#0B7A6D] text-white rounded-2xl font-semibold text-sm shadow-[0_10px_24px_rgba(14,139,124,0.26)] transition-all focus:outline-none focus:ring-2 focus:ring-[#0E8B7C] focus:ring-offset-2 flex items-center justify-between disabled:opacity-70 disabled:cursor-not-allowed group mt-2"
          >
            {loading ? (
              <span className="mx-auto text-sm">Updating...</span>
            ) : (
              <>
                <span>Update Password</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </>
            )}
          </button>
        </form>
      </div>
    </AuthSplitLayout>
  );
};

export default ResetPassword;
