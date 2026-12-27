import { useState } from 'react';
import { useNavigate, Navigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { Lock, User, ArrowRight, AlertCircle } from 'lucide-react';
import AuthSplitLayout from '../components/layout/AuthSplitLayout';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { login, user } = useAuth();
  const navigate = useNavigate();

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const validateForm = () => {
    if (!email) {
      setError('This field is required');
      return false;
    }
    // Loose check: some existing accounts (e.g. the seeded admin) have no dot in the domain.
    const emailPattern = /^[^@\s]+@[^@\s]+$/;
    if (!emailPattern.test(email)) {
      setError('Please enter a valid email address');
      return false;
    }
    if (!password) {
      setError('This field is required');
      return false;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!validateForm()) return;
    setLoading(true);
    try {
      const response = await api.login({ email, password });
      login(response.data.token, response.data.user);
      if (response.data.requires_password_update) {
        navigate('/update-password');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout>
      <div>
        <p className="helix-eyebrow">SECURE RESEARCH WORKSPACE</p>
        <h2 className="font-serif text-[32px] font-medium text-[#0B2533] tracking-tight leading-tight mt-2">
          Welcome back
        </h2>
        <p className="text-sm text-[#5B6F7A] mt-1.5">
          Sign in to continue your protein analysis.
        </p>

        {/* Segmented pill switch */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#EFF4F4] border border-[#E1E9EA] mt-7 mb-6">
          <Link
            to="/login"
            className="py-2.5 text-center text-sm font-semibold rounded-lg bg-white text-[#0B2533] shadow-sm transition-all"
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

        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="p-3.5 bg-[#FFF1F2] border border-[#FECDD3] rounded-xl flex items-start text-[#BE123C] text-sm">
              <AlertCircle className="w-5 h-5 mr-2.5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Email */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0B2533]">
              Username or Email
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <User className="w-4 h-4 text-[#8FA7B3]" />
              </div>
              <input
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-12 pl-10 pr-4 bg-white border border-[#DCE5E6] rounded-xl text-sm text-[#0B2533] placeholder-[#8FA7B3] focus:outline-none focus:ring-2 focus:ring-[#0E8B7C]/20 focus:border-[#0E8B7C] transition-all"
                placeholder="researcher@example.com"
                required
              />
            </div>
          </div>

          {/* Password */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-[#0B2533]">Password</label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[#0E8B7C] hover:text-[#0B7A6D] transition-colors"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Lock className="w-4 h-4 text-[#8FA7B3]" />
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-12 pl-10 pr-4 bg-white border border-[#DCE5E6] rounded-xl text-sm text-[#0B2533] placeholder-[#8FA7B3] focus:outline-none focus:ring-2 focus:ring-[#0E8B7C]/20 focus:border-[#0E8B7C] transition-all"
                placeholder="Enter your password"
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
              <span className="mx-auto w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </>
            )}
          </button>
        </form>
      </div>
    </AuthSplitLayout>
  );
};

export default Login;
