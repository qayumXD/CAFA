import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowRight, ArrowLeft, AlertCircle, CheckCircle2 } from 'lucide-react';
import backendApi from '../services/api';
import AuthSplitLayout from '../components/layout/AuthSplitLayout';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email) {
      setError('Email is required');
      return;
    }
    setLoading(true);
    try {
      await backendApi.forgotPassword(email);
      setSent(true);
    } catch {
      setError('Failed to send reset link');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout>
      <div>
        <p className="helix-eyebrow">SECURE RESEARCH WORKSPACE</p>
        <h2 className="font-serif text-[32px] font-medium text-[#0B2533] tracking-tight leading-tight mt-2">
          Reset Your Password
        </h2>
        <p className="text-sm text-[#5B6F7A] mt-1.5">
          Enter your registered email address to receive a password reset link.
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

        {sent ? (
          <div className="p-5 bg-[#DDF3EE] border border-[#B5E8DD] rounded-2xl text-[#0F766E] text-sm flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#0F9F6E]" />
            <p className="leading-relaxed">
              If this email is registered, a reset link has been sent. Check your inbox and spam folder.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="p-3.5 bg-[#FFF1F2] border border-[#FECDD3] rounded-xl flex items-start text-[#BE123C] text-sm">
                <AlertCircle className="w-5 h-5 mr-2.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0B2533]">Email</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                  <Mail className="w-4 h-4 text-[#8FA7B3]" />
                </div>
                <input
                  type="email"
                  className="w-full h-12 pl-10 pr-4 bg-white border border-[#DCE5E6] rounded-xl text-sm text-[#0B2533] placeholder-[#8FA7B3] focus:outline-none focus:ring-2 focus:ring-[#0E8B7C]/20 focus:border-[#0E8B7C] transition-all"
                  placeholder="researcher@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 px-5 bg-[#0E8B7C] hover:bg-[#0B7A6D] text-white rounded-2xl font-semibold text-sm shadow-[0_10px_24px_rgba(14,139,124,0.26)] transition-all focus:outline-none focus:ring-2 focus:ring-[#0E8B7C] focus:ring-offset-2 flex items-center justify-between disabled:opacity-70 disabled:cursor-not-allowed group"
            >
              {loading ? (
                <span className="mx-auto text-sm">Sending...</span>
              ) : (
                <>
                  <span>Send Reset Link</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>
        )}

        <div className="mt-6">
          <Link
            to="/login"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#0E8B7C] hover:text-[#0B7A6D] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Login</span>
          </Link>
        </div>
      </div>
    </AuthSplitLayout>
  );
};

export default ForgotPassword;
