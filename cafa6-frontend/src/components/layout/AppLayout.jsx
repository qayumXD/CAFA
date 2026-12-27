import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Dna, LogOut, Plus, History, ChartLine, Shield, Home } from 'lucide-react';
import { cn } from '../../utils/cn';

const ROUTE_META = [
  { path: '/overview', eyebrow: 'RESEARCH WORKSPACE', title: 'Overview' },
  { path: '/submit', eyebrow: 'NEW ANALYSIS', title: 'New prediction' },
  { path: '/dashboard', eyebrow: 'FUNCTIONAL ANNOTATION', title: 'Prediction result' },
  { path: '/history', eyebrow: 'SAVED RESEARCH', title: 'Prediction history' },
  { path: '/evaluation', eyebrow: 'CAFA-6 PERFORMANCE', title: 'Model evaluation' },
  { path: '/admin', eyebrow: 'SYSTEM MANAGEMENT', title: 'Administration' },
  { path: '/update-password', eyebrow: 'ACCOUNT SECURITY', title: 'Update password' },
];

const getInitials = (name, email) => {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
};

const AppLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    { name: 'Overview', path: '/overview', icon: Home },
    { name: 'New prediction', path: '/submit', icon: Plus },
    { name: 'History', path: '/history', icon: History },
    { name: 'Evaluation', path: '/evaluation', icon: ChartLine },
  ];

  if (user?.role === 'admin') {
    navItems.push({ name: 'Administration', path: '/admin', icon: Shield });
  }

  const currentHeader = ROUTE_META.find((r) => location.pathname.startsWith(r.path)) || {
    eyebrow: 'RESEARCH WORKSPACE',
    title: 'HelixScope',
  };

  const initials = getInitials(user?.name, user?.email);

  return (
    <div className="min-h-screen bg-[#EFF4F4] text-[#0B2533] flex">
      {/* Sidebar */}
      <aside className="w-[272px] bg-[#0A1F2E] text-[#8FA7B3] hidden md:flex flex-col shrink-0 border-r border-white/[0.06]">
        <div className="px-6 pt-7 pb-6 flex items-center gap-3.5 shrink-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2DD4BF] to-[#0E8B7C] flex items-center justify-center shadow-[0_6px_16px_rgba(45,212,191,0.25)] shrink-0">
            <Dna className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-[18px] font-bold tracking-tight text-white leading-none">
              HelixScope
            </div>
            <div className="text-[10px] font-semibold tracking-[0.2em] uppercase text-[#6D8896] mt-1.5">
              CAFA-6 PREDICTOR
            </div>
          </div>
        </div>

        <nav className="flex-1 py-3 px-4 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  'flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition-colors duration-200 group relative overflow-hidden',
                  isActive
                    ? 'bg-[#0F3B42] text-white font-medium'
                    : 'text-[#8FA7B3] hover:bg-white/[0.04] hover:text-white font-medium'
                )}
              >
                {isActive && (
                  <div className="absolute left-0 top-0 bottom-0 w-[3px] bg-[#2DD4BF]" />
                )}
                <Icon
                  className={cn(
                    'w-[18px] h-[18px] shrink-0 transition-colors',
                    isActive ? 'text-[#5EEAD4]' : 'text-[#6D8896] group-hover:text-[#B7CDD4]'
                  )}
                />
                <span className="truncate">{item.name}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/[0.07] shrink-0">
          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#2DD4BF] text-[#0A1F2E] font-bold text-xs flex items-center justify-center shrink-0 tracking-wide">
                {initials}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-semibold truncate text-white">
                  {user?.name || user?.email}
                </span>
                <span className="text-xs text-[#8FA7B3] truncate capitalize">
                  {user?.role || user?.email}
                </span>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="p-2 text-[#8FA7B3] hover:text-[#5EEAD4] transition-colors rounded-xl hover:bg-white/[0.06] shrink-0"
              title="Logout"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Mobile Header */}
        <header className="md:hidden bg-white border-b border-[#E1E9EA] shrink-0">
          <div className="h-16 flex items-center justify-between px-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#2DD4BF] to-[#0E8B7C] flex items-center justify-center shrink-0">
                <Dna className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <span className="font-bold text-base text-[#0B2533] tracking-tight block leading-none">
                  HelixScope
                </span>
                <span className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[#0F766E] block mt-0.5 truncate">
                  {currentHeader.title}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/submit"
                className="bg-[#0E8B7C] hover:bg-[#0B7A6D] text-white text-xs font-semibold px-3.5 py-2 rounded-xl shadow-[0_6px_16px_rgba(14,139,124,0.2)] transition-colors"
              >
                New prediction
              </Link>
              <button
                onClick={handleLogout}
                className="text-[#5B6F7A] hover:text-[#0B2533] p-2 rounded-lg hover:bg-[#EFF4F4]"
                title="Logout"
                aria-label="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          <nav className="flex items-center gap-1.5 px-4 pb-2.5 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname.startsWith(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={cn(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors',
                    isActive
                      ? 'bg-[#0F3B42] text-white'
                      : 'bg-[#EFF4F4] text-[#5B6F7A] hover:text-[#0B2533]'
                  )}
                >
                  <Icon className={cn('w-3.5 h-3.5', isActive ? 'text-[#5EEAD4]' : 'text-[#5B6F7A]')} />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>
        </header>

        {/* Desktop Top Header */}
        <header className="hidden md:flex h-20 bg-white border-b border-[#E1E9EA] px-10 items-center justify-between shrink-0">
          <div>
            <p className="helix-eyebrow">{currentHeader.eyebrow}</p>
            <h1 className="font-serif text-[26px] font-medium text-[#0B2533] leading-tight tracking-tight mt-0.5">
              {currentHeader.title}
            </h1>
          </div>
          <Link
            to="/submit"
            className="bg-[#0E8B7C] hover:bg-[#0B7A6D] text-white text-sm font-semibold px-5 py-2.5 rounded-2xl shadow-[0_8px_20px_rgba(14,139,124,0.22)] transition-all inline-flex items-center gap-2"
          >
            New prediction
          </Link>
        </header>

        <div className="flex-1 overflow-auto bg-[#EFF4F4] relative">
          <div className="p-5 md:p-10 max-w-7xl mx-auto relative z-10">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
};

export default AppLayout;
