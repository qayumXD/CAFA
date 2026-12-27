// src/pages/UpdatePassword.jsx
import { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { Lock, ArrowRight, AlertCircle } from 'lucide-react';
import backendApi from '../services/api';
import { useAuth } from '../context/AuthContext';
import AuthSplitLayout from '../components/layout/AuthSplitLayout';

const UpdatePassword = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Guard: if user does not need password update, redirect
  if (user && user.password_updated) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('All fields are required');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await backendApi.updatePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      // Success – redirect to dashboard
      navigate('/dashboard');
    } catch (e) {
      setError(e.response?.data?.msg || e.response?.data?.message || 'Failed to update password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout embedded>
      <div>
        <p className="helix-eyebrow">SECURE RESEARCH WORKSPACE</p>
        <h2 className="font-serif text-[30px] font-medium text-[#0B2533] tracking-tight leading-tight mt-2">
          Please Update Your Password
        </h2>
        <p className="text-sm text-[#5B6F7A] mt-1.5 mb-6 leading-relaxed">
          Your password does not meet our new security requirements. Please set a new password to continue.
        </p>

        {error && (
          <div className="p-3.5 bg-[#FFF1F2] border border-[#FECDD3] rounded-xl flex items-start text-[#BE123C] text-sm mb-5">
            <AlertCircle className="w-5 h-5 mr-2.5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0B2533]">Current Password</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Lock className="w-4 h-4 text-[#8FA7B3]" />
              </div>
              <input
                type="password"
                className="w-full h-12 pl-10 pr-4 bg-white border border-[#DCE5E6] rounded-xl text-sm text-[#0B2533] placeholder-[#8FA7B3] focus:outline-none focus:ring-2 focus:ring-[#0E8B7C]/20 focus:border-[#0E8B7C] transition-all"
                placeholder="Enter current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
          </div>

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
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#0B2533]">Confirm New Password</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Lock className="w-4 h-4 text-[#8FA7B3]" />
              </div>
              <input
                type="password"
                className="w-full h-12 pl-10 pr-4 bg-white border border-[#DCE5E6] rounded-xl text-sm text-[#0B2533] placeholder-[#8FA7B3] focus:outline-none focus:ring-2 focus:ring-[#0E8B7C]/20 focus:border-[#0E8B7C] transition-all"
                placeholder="Repeat new password"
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

export default UpdatePassword;
