import { useEffect, useState, useCallback } from 'react';
import backendApi from '../services/api';
import {
  Users,
  Activity,
  Database,
  CheckSquare,
  Trash2,
  Edit3,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  AlertTriangle,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Navigate } from 'react-router-dom';

const AdminPanel = () => {
  const { user: currentUser } = useAuth();

  // State management
  const [stats, setStats] = useState({
    total_users: 0,
    total_submissions: 0,
    system_status: 'Operational',
    model_version: 'v1.4.2',
  });
  const [statsLoading, setStatsLoading] = useState(true);

  const [usersData, setUsersData] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);

  // Notification banners (success / error)
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Modal state for Delete confirmation
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    user: null,
    isDeleting: false,
  });

  // Modal / popover state for Role edit
  const [editRoleModal, setEditRoleModal] = useState({
    isOpen: false,
    user: null,
    selectedRole: 'researcher',
    isUpdating: false,
  });

  // Inline role update loading tracker (user ID being updated)
  const [updatingUserId, setUpdatingUserId] = useState(null);

  // Clear feedback after 5 seconds
  useEffect(() => {
    if (feedback.message) {
      const timer = setTimeout(() => {
        setFeedback({ type: '', message: '' });
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [feedback.message]);

  // Fetch admin stats
  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const res = await backendApi.getAdminStats();
      if (res.data) {
        setStats(res.data);
      }
    } catch (err) {
      console.error('Failed to load admin stats:', err);
      const errMsg = err.response?.data?.msg || 'Could not fetch system statistics';
      setFeedback({ type: 'error', message: errMsg });
    } finally {
      setStatsLoading(false);
    }
  }, []);

  // Fetch users list
  const fetchUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const res = await backendApi.getAdminUsers();
      setUsersData(res.data || []);
    } catch (err) {
      console.error('Failed to load admin users:', err);
      const errMsg = err.response?.data?.msg || 'Could not fetch user management data';
      setFeedback({ type: 'error', message: errMsg });
    } finally {
      setUsersLoading(false);
    }
  }, []);

  // Load dashboard data on mount
  useEffect(() => {
    if (currentUser?.role === 'admin') {
      // Data fetch on mount; the loading flags it sets are intended.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchStats();
      fetchUsers();
    }
  }, [currentUser?.role, fetchStats, fetchUsers]);

  // Refresh all data
  const handleRefreshAll = () => {
    fetchStats();
    fetchUsers();
  };

  // Execute Role Update via API
  const handleRoleChange = async (targetUser, newRole) => {
    if (!targetUser || !newRole) return;
    if (targetUser.role === newRole) return;

    setUpdatingUserId(targetUser.id);
    try {
      await backendApi.updateUserRole(targetUser.id, newRole);

      // Update local state immediately
      setUsersData((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, role: newRole } : u))
      );

      setFeedback({
        type: 'success',
        message: `Successfully changed role for "${targetUser.full_name || targetUser.email}" to "${newRole}".`,
      });

      // Close modal if open
      setEditRoleModal({
        isOpen: false,
        user: null,
        selectedRole: 'researcher',
        isUpdating: false,
      });
    } catch (err) {
      console.error('Role update failed:', err);
      const errMsg = err.response?.data?.msg || 'Failed to update user role';
      setFeedback({ type: 'error', message: errMsg });
    } finally {
      setUpdatingUserId(null);
    }
  };

  // Confirm and Execute User Deletion via API
  const handleConfirmDelete = async () => {
    if (!deleteModal.user) return;
    const target = deleteModal.user;

    setDeleteModal((prev) => ({ ...prev, isDeleting: true }));
    try {
      await backendApi.deleteUser(target.id);

      // Remove from table state
      setUsersData((prev) => prev.filter((u) => u.id !== target.id));

      // Decrement stats user count
      setStats((prev) => ({
        ...prev,
        total_users: Math.max(0, prev.total_users - 1),
      }));

      setFeedback({
        type: 'success',
        message: `User "${target.full_name || target.email}" was successfully deleted.`,
      });

      setDeleteModal({ isOpen: false, user: null, isDeleting: false });
    } catch (err) {
      console.error('Delete user failed:', err);
      const errMsg = err.response?.data?.msg || 'Failed to delete user';
      setFeedback({ type: 'error', message: errMsg });
      setDeleteModal((prev) => ({ ...prev, isDeleting: false }));
    }
  };

  // Redirect non-admins after all hooks have been declared
  if (currentUser?.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="helix-eyebrow">RBAC PROTECTED</p>
          <h2 className="font-serif text-3xl font-medium text-[#0B2533] tracking-tight mt-1.5">
            Admin Dashboard
          </h2>
          <p className="text-sm text-[#5B6F7A] mt-1.5">
            Manage users and monitor system performance.
          </p>
        </div>
        <button
          onClick={handleRefreshAll}
          disabled={statsLoading || usersLoading}
          className="inline-flex items-center px-5 py-2.5 bg-white hover:bg-[#F3F7F7] text-[#0B2533] border border-[#DCE5E6] rounded-2xl text-sm font-semibold transition-colors shadow-xs disabled:opacity-50"
          title="Refresh Data"
        >
          <RefreshCw
            className={`w-4 h-4 mr-2 text-[#0E8B7C] ${
              statsLoading || usersLoading ? 'animate-spin' : ''
            }`}
          />
          Refresh
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback.message && (
        <div
          className={`p-4 rounded-2xl flex items-center justify-between border transition-all ${
            feedback.type === 'success'
              ? 'bg-[#DDF3EE] border-[#B5E8DD] text-[#0F766E]'
              : 'bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C]'
          }`}
        >
          <div className="flex items-center gap-3">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-[#0F9F6E] shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-[#E11D48] shrink-0" />
            )}
            <span className="text-sm font-medium">{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback({ type: '', message: '' })}
            className="text-[#5B6F7A] hover:text-[#0B2533] p-1 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. Stats Dashboard Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Card 1: Total Users */}
        <div className="helix-card p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B6F7A]">
              Total Users
            </p>
            <div className="w-9 h-9 rounded-xl bg-[#DDF3EE] text-[#0E8B7C] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          {statsLoading ? (
            <div className="flex items-center gap-2 mt-4">
              <span className="w-5 h-5 border-2 border-[#0E8B7C] border-t-transparent rounded-full animate-spin"></span>
              <span className="text-[#5B6F7A] text-sm">Loading...</span>
            </div>
          ) : (
            <p className="text-3xl font-bold text-[#0B2533] font-mono mt-4">{stats.total_users}</p>
          )}
        </div>

        {/* Card 2: Total Submissions */}
        <div className="helix-card p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B6F7A]">
              Total Submissions
            </p>
            <div className="w-9 h-9 rounded-xl bg-[#DDF3EE] text-[#0E8B7C] flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          {statsLoading ? (
            <div className="flex items-center gap-2 mt-4">
              <span className="w-5 h-5 border-2 border-[#0E8B7C] border-t-transparent rounded-full animate-spin"></span>
              <span className="text-[#5B6F7A] text-sm">Loading...</span>
            </div>
          ) : (
            <p className="text-3xl font-bold text-[#0B2533] font-mono mt-4">
              {stats.total_submissions}
            </p>
          )}
        </div>

        {/* Card 3: System Status */}
        <div className="helix-card p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B6F7A]">
              System Status
            </p>
            <div className="w-9 h-9 rounded-xl bg-[#DDF3EE] text-[#0F9F6E] flex items-center justify-center">
              <CheckSquare className="w-4 h-4" />
            </div>
          </div>
          {statsLoading ? (
            <div className="flex items-center gap-2 mt-4">
              <span className="w-5 h-5 border-2 border-[#0E8B7C] border-t-transparent rounded-full animate-spin"></span>
              <span className="text-[#5B6F7A] text-sm">Checking...</span>
            </div>
          ) : (
            <p className="text-xl font-bold text-[#0F9F6E] flex items-center mt-4">
              <span className="w-2.5 h-2.5 bg-[#0F9F6E] rounded-full mr-2"></span>
              {stats.system_status || 'Operational'}
            </p>
          )}
        </div>

        {/* Card 4: Model Version */}
        <div className="helix-card p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B6F7A]">
              Model Version
            </p>
            <div className="w-9 h-9 rounded-xl bg-[#DDF3EE] text-[#0E8B7C] flex items-center justify-center">
              <Database className="w-4 h-4" />
            </div>
          </div>
          {statsLoading ? (
            <div className="flex items-center gap-2 mt-4">
              <span className="w-5 h-5 border-2 border-[#0E8B7C] border-t-transparent rounded-full animate-spin"></span>
              <span className="text-[#5B6F7A] text-sm">Checking...</span>
            </div>
          ) : (
            <p className="text-2xl font-bold font-mono text-[#0B2533] mt-4">
              {stats.model_version || 'v1.4.2'}
            </p>
          )}
        </div>
      </div>

      {/* 2 & 3. User Management Table */}
      <div className="helix-card overflow-hidden">
        <div className="p-7 border-b border-[#E1E9EA] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="helix-eyebrow">USER ACCESS</p>
            <h2 className="font-serif text-2xl font-medium text-[#0B2533] mt-1">
              User Management
            </h2>
            <p className="text-xs text-[#5B6F7A] mt-1">
              View and manage all registered accounts, role privileges, and submissions.
            </p>
          </div>
          <span className="px-3.5 py-1.5 bg-[#F3F7F7] text-[#0B2533] border border-[#E1E9EA] rounded-full text-xs font-mono font-semibold self-start sm:self-auto">
            {usersData.length} Registered
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F3F7F7] border-b border-[#E1E9EA] text-[11px] uppercase tracking-[0.12em] text-[#5B6F7A] font-semibold">
                <th className="px-7 py-4">User</th>
                <th className="px-7 py-4">Role</th>
                <th className="px-7 py-4">Submissions</th>
                <th className="px-7 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F3]">
              {usersLoading ? (
                <tr>
                  <td colSpan="4" className="px-7 py-14 text-center text-[#5B6F7A]">
                    <div className="inline-flex items-center text-sm">
                      <span className="w-5 h-5 border-2 border-[#0E8B7C] border-t-transparent rounded-full animate-spin mr-3"></span>
                      Loading users from database...
                    </div>
                  </td>
                </tr>
              ) : usersData.length === 0 ? (
                <tr>
                  <td colSpan="4" className="px-7 py-14 text-center text-[#5B6F7A] text-sm">
                    No users found in database.
                  </td>
                </tr>
              ) : (
                usersData.map((u) => {
                  const isCurrentAdmin = currentUser?.email === u.email;
                  const isUpdating = updatingUserId === u.id;

                  return (
                    <tr key={u.id} className="hover:bg-[#F8FAFA] transition-colors">
                      {/* USER Column: full_name and email underneath */}
                      <td className="px-7 py-4 whitespace-nowrap">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[#0B2533]">
                              {u.full_name || u.name || 'Unnamed User'}
                            </span>
                            {isCurrentAdmin && (
                              <span className="text-[10px] bg-[#EFF4F4] text-[#5B6F7A] px-2 py-0.5 rounded-full font-mono border border-[#E1E9EA]">
                                You
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-[#5B6F7A] font-mono mt-0.5">{u.email}</span>
                        </div>
                      </td>

                      {/* ROLE Column: Admin = dark teal soft, Researcher = mint soft */}
                      <td className="px-7 py-4 whitespace-nowrap text-sm">
                        {u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#0F3B42]/10 text-[#0F3B42] border border-[#0F3B42]/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#0F3B42]"></span>
                            Admin
                          </span>
                        ) : u.role === 'researcher' ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#DDF3EE] text-[#0F766E] border border-[#B5E8DD]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#0E8B7C]"></span>
                            Researcher
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#F3F7F7] text-[#5B6F7A] border border-[#E1E9EA]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#8FA7B3]"></span>
                            {u.role}
                          </span>
                        )}
                      </td>

                      {/* SUBMISSIONS Column: Total count of sequences submitted by that user */}
                      <td className="px-7 py-4 whitespace-nowrap text-sm font-mono text-[#0B2533]">
                        <span className="px-2.5 py-1 bg-[#F3F7F7] rounded-full border border-[#E1E9EA] text-xs font-medium">
                          {u.submissions ?? 0} sequences
                        </span>
                      </td>

                      {/* ACTIONS Column: Edit Role dropdown/toggle & Delete with confirmation modal */}
                      <td className="px-7 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="inline-flex items-center gap-2 justify-end">
                          {/* Interactive Edit Role Dropdown */}
                          <div className="relative inline-block">
                            <select
                              value={u.role}
                              disabled={isUpdating}
                              onChange={(e) => handleRoleChange(u, e.target.value)}
                              className="appearance-none bg-white hover:bg-[#F3F7F7] text-[#0B2533] text-xs font-semibold py-2 pl-3 pr-8 border border-[#DCE5E6] rounded-xl cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-[#0E8B7C]/20 focus:border-[#0E8B7C] disabled:opacity-50"
                              title="Change user role"
                            >
                              <option value="researcher" className="bg-white text-[#0B2533]">
                                Researcher
                              </option>
                              <option value="admin" className="bg-white text-[#0B2533]">
                                Admin
                              </option>
                            </select>
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-[#5B6F7A]">
                              {isUpdating ? (
                                <span className="w-3 h-3 border-2 border-[#0E8B7C] border-t-transparent rounded-full animate-spin"></span>
                              ) : (
                                <Edit3 className="w-3 h-3" />
                              )}
                            </div>
                          </div>

                          {/* Alternative Edit Modal Trigger Button */}
                          <button
                            onClick={() =>
                              setEditRoleModal({
                                isOpen: true,
                                user: u,
                                selectedRole: u.role || 'researcher',
                                isUpdating: false,
                              })
                            }
                            className="p-2 text-[#5B6F7A] hover:text-[#0E8B7C] hover:bg-[#DDF3EE]/60 rounded-xl transition-colors border border-transparent hover:border-[#B5E8DD]"
                            title="Edit Role Modal"
                          >
                            <UserCheck className="w-4 h-4" />
                          </button>

                          {/* Delete Button with Confirmation Popup Window */}
                          <button
                            onClick={() =>
                              setDeleteModal({
                                isOpen: true,
                                user: u,
                                isDeleting: false,
                              })
                            }
                            disabled={isCurrentAdmin}
                            className={`p-2 rounded-xl transition-colors border ${
                              isCurrentAdmin
                                ? 'text-[#C2D0D3] border-transparent cursor-not-allowed'
                                : 'text-[#E11D48] hover:text-[#BE123C] hover:bg-[#FFF1F2] border-transparent hover:border-[#FECDD3]'
                            }`}
                            title={
                              isCurrentAdmin
                                ? 'Cannot delete your own admin account'
                                : 'Delete user'
                            }
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Popup Window / Modal */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1F2E]/50 backdrop-blur-xs">
          <div className="bg-white border border-[#E1E9EA] rounded-[24px] max-w-md w-full p-7 shadow-[0_24px_60px_rgba(11,37,51,0.22)] relative">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-[#FFF1F2] border border-[#FECDD3] rounded-2xl text-[#E11D48] shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h3 className="font-serif text-xl font-medium text-[#0B2533]">
                  Confirm User Deletion
                </h3>
                <p className="text-sm text-[#5B6F7A] mt-2 leading-relaxed">
                  Are you sure you want to permanently delete user{' '}
                  <span className="font-semibold text-[#0B2533]">
                    "{deleteModal.user?.full_name || deleteModal.user?.email}"
                  </span>
                  ?
                </p>
                <div className="mt-4 p-3.5 bg-[#F8FAFA] rounded-xl border border-[#E1E9EA] text-xs text-[#5B6F7A] font-mono space-y-1">
                  <div>Email: {deleteModal.user?.email}</div>
                  <div>Role: {deleteModal.user?.role}</div>
                  <div>Submissions: {deleteModal.user?.submissions || 0}</div>
                </div>
                <p className="text-xs text-[#BE123C] font-medium mt-3">
                  This action is irreversible and removes the user from the database.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setDeleteModal({ isOpen: false, user: null, isDeleting: false })}
                disabled={deleteModal.isDeleting}
                className="px-5 py-2.5 bg-white hover:bg-[#F3F7F7] text-[#0B2533] border border-[#DCE5E6] rounded-2xl text-sm font-semibold transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={deleteModal.isDeleting}
                className="px-5 py-2.5 bg-[#E11D48] hover:bg-[#BE123C] text-white rounded-2xl text-sm font-semibold transition-colors flex items-center gap-2 disabled:opacity-50 shadow-xs"
              >
                {deleteModal.isDeleting ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    Delete User
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Role Modal / Dialog */}
      {editRoleModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A1F2E]/50 backdrop-blur-xs">
          <div className="bg-white border border-[#E1E9EA] rounded-[24px] max-w-md w-full p-7 shadow-[0_24px_60px_rgba(11,37,51,0.22)] relative">
            <div className="flex items-center justify-between pb-4 border-b border-[#E1E9EA]">
              <h3 className="font-serif text-xl font-medium text-[#0B2533] flex items-center gap-2.5">
                <UserCheck className="w-5 h-5 text-[#0E8B7C]" />
                Change User Role
              </h3>
              <button
                onClick={() =>
                  setEditRoleModal({
                    isOpen: false,
                    user: null,
                    selectedRole: 'researcher',
                    isUpdating: false,
                  })
                }
                className="text-[#5B6F7A] hover:text-[#0B2533] p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-5 space-y-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B6F7A]">
                  Target User
                </p>
                <p className="text-sm font-semibold text-[#0B2533] mt-1">
                  {editRoleModal.user?.full_name || editRoleModal.user?.email}
                </p>
                <p className="text-xs text-[#5B6F7A] font-mono">{editRoleModal.user?.email}</p>
              </div>

              <div>
                <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B6F7A] block mb-2.5">
                  Select New Role
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setEditRoleModal((prev) => ({ ...prev, selectedRole: 'researcher' }))
                    }
                    className={`p-3.5 rounded-2xl border text-left transition-all ${
                      editRoleModal.selectedRole === 'researcher'
                        ? 'bg-[#DDF3EE] border-[#0E8B7C] text-[#0F766E] ring-2 ring-[#0E8B7C]/20'
                        : 'bg-[#F8FAFA] border-[#E1E9EA] text-[#5B6F7A] hover:border-[#C9D6D8]'
                    }`}
                  >
                    <div className="text-sm font-semibold">Researcher</div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      Submit sequences & view history
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setEditRoleModal((prev) => ({ ...prev, selectedRole: 'admin' }))
                    }
                    className={`p-3.5 rounded-2xl border text-left transition-all ${
                      editRoleModal.selectedRole === 'admin'
                        ? 'bg-[#0F3B42]/10 border-[#0F3B42] text-[#0F3B42] ring-2 ring-[#0F3B42]/20'
                        : 'bg-[#F8FAFA] border-[#E1E9EA] text-[#5B6F7A] hover:border-[#C9D6D8]'
                    }`}
                  >
                    <div className="text-sm font-semibold">Admin</div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      Full system & user access
                    </div>
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E1E9EA] flex items-center justify-end gap-3">
              <button
                onClick={() =>
                  setEditRoleModal({
                    isOpen: false,
                    user: null,
                    selectedRole: 'researcher',
                    isUpdating: false,
                  })
                }
                disabled={editRoleModal.isUpdating}
                className="px-5 py-2.5 bg-white hover:bg-[#F3F7F7] text-[#0B2533] border border-[#DCE5E6] rounded-2xl text-sm font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleRoleChange(editRoleModal.user, editRoleModal.selectedRole)}
                disabled={
                  editRoleModal.isUpdating ||
                  editRoleModal.selectedRole === editRoleModal.user?.role
                }
                className="px-5 py-2.5 bg-[#0E8B7C] hover:bg-[#0B7A6D] text-white rounded-2xl text-sm font-semibold transition-colors flex items-center gap-2 disabled:opacity-50 shadow-[0_8px_20px_rgba(14,139,124,0.2)]"
              >
                {updatingUserId === editRoleModal.user?.id ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    Saving...
                  </>
                ) : (
                  'Apply Role'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPanel;
