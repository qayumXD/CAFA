import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import backendApi from '../services/api';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Database,
  Sparkles,
  Target,
} from 'lucide-react';
import { cn } from '../utils/cn';

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Upload FASTA',
    description: 'Paste a sequence or load an example',
    to: '/submit',
  },
  {
    num: '02',
    title: 'Review predictions',
    description: 'Filter GO terms by aspect and confidence',
    to: '/dashboard',
  },
  {
    num: '03',
    title: 'Export evidence',
    description: 'Download results and model metrics',
    to: '/evaluation',
  },
];

const getStatusClass = (status) => {
  switch (status) {
    case 'completed':
      return 'clinical-status clinical-status-completed';
    case 'pending':
      return 'clinical-status clinical-status-pending';
    case 'failed':
      return 'clinical-status clinical-status-failed';
    default:
      return 'clinical-status clinical-status-default';
  }
};

const Overview = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [history, setHistory] = useState(null);
  const [evalStats, setEvalStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const loadOverview = async () => {
      setLoading(true);
      const [historyRes, evalRes] = await Promise.allSettled([
        backendApi.getHistory(),
        backendApi.getEvaluationStats(),
      ]);

      if (!active) return;

      if (historyRes.status === 'fulfilled' && Array.isArray(historyRes.value?.data)) {
        setHistory(historyRes.value.data);
      } else {
        setHistory(null);
      }

      if (evalRes.status === 'fulfilled' && evalRes.value?.data) {
        setEvalStats(evalRes.value.data);
      } else {
        setEvalStats(null);
      }

      setLoading(false);
    };

    loadOverview();
    return () => {
      active = false;
    };
  }, []);

  const hasHistory = Array.isArray(history);
  const savedSequences = hasHistory ? history.length : null;
  const completedRuns = hasHistory
    ? history.filter((item) => item.status === 'completed').length
    : null;

  const rawConfidence =
    evalStats && evalStats.average_confidence !== undefined && evalStats.average_confidence !== null
      ? Number(evalStats.average_confidence)
      : null;
  const hasConfidence = rawConfidence !== null && Number.isFinite(rawConfidence);
  const formattedConfidence = hasConfidence
    ? `${(rawConfidence <= 1 ? rawConfidence * 100 : rawConfidence).toFixed(1)}%`
    : null;

  const rawF1 =
    evalStats && evalStats.mean_wfmax !== undefined && evalStats.mean_wfmax !== null
      ? Number(evalStats.mean_wfmax)
      : null;
  const hasF1 = rawF1 !== null && Number.isFinite(rawF1);

  const statCards = [
    savedSequences !== null && {
      label: 'Saved sequences',
      value: savedSequences,
      caption: 'Submitted FASTA jobs',
      icon: Database,
    },
    completedRuns !== null && {
      label: 'Predictions',
      value: completedRuns,
      caption: 'Completed model runs',
      icon: CheckCircle2,
    },
    formattedConfidence !== null && {
      label: 'Mean confidence',
      value: formattedConfidence,
      caption: 'Across stored results',
      icon: Sparkles,
    },
    hasF1 && {
      label: 'Validation wFmax',
      value: rawF1.toFixed(3),
      caption: 'V4 model, grouped holdout',
      icon: Target,
    },
  ].filter(Boolean);

  const recentAnalyses = hasHistory ? history.slice(0, 5) : [];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Dark gradient hero */}
      <div className="helix-hero-gradient rounded-[24px] p-7 md:p-10 text-white relative overflow-hidden shadow-[0_14px_34px_rgba(11,37,51,0.14)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 w-80 h-80 rounded-full border border-white/[0.08]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-24 -bottom-28 w-64 h-64 rounded-full border border-[#5EEAD4]/[0.08]"
        />

        <div className="relative z-10 max-w-2xl">
          <p className="helix-eyebrow-dark mb-3">CAFA-6 FUNCTIONAL ANNOTATION</p>
          <h2 className="font-serif text-[32px] sm:text-[40px] font-medium text-white leading-[1.1] tracking-tight">
            Welcome, {user?.name || 'Researcher'}. What will you discover today?
          </h2>
          <p className="text-[#B7CDD4] text-sm sm:text-[15px] leading-relaxed mt-3.5 max-w-xl">
            Submit raw amino-acid sequences, inspect Gene Ontology assignments, and keep every
            analysis reproducible.
          </p>

          <div className="flex flex-wrap items-center gap-3 mt-7">
            <Link
              to="/submit"
              className="inline-flex items-center gap-2 px-5 py-3 bg-[#0E8B7C] hover:bg-[#0B7A6D] text-white rounded-2xl text-sm font-semibold shadow-[0_10px_24px_rgba(14,139,124,0.28)] transition-all"
            >
              <span>Start a prediction</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/evaluation"
              className="inline-flex items-center gap-2 px-5 py-3 bg-white/[0.06] hover:bg-white/[0.12] border border-white/20 text-white rounded-2xl text-sm font-semibold transition-all"
            >
              <span>View model evidence</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Stat Cards (only cards with available numbers are rendered) */}
      {!loading && statCards.length > 0 && (
        <div
          className={cn(
            'grid grid-cols-1 sm:grid-cols-2 gap-6',
            statCards.length >= 4
              ? 'lg:grid-cols-4'
              : statCards.length === 3
              ? 'lg:grid-cols-3'
              : 'lg:grid-cols-2'
          )}
        >
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="helix-card p-6 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B6F7A]">
                    {card.label}
                  </p>
                  <div className="w-9 h-9 rounded-xl bg-[#DDF3EE] text-[#0E8B7C] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-4">
                  <p className="text-3xl font-bold text-[#0B2533] font-mono tracking-tight">
                    {card.value}
                  </p>
                  <p className="text-xs text-[#5B6F7A] mt-1">{card.caption}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3-step workflow strip */}
      <div className="helix-card p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="helix-eyebrow">A SIMPLE WORKFLOW</p>
            <h3 className="font-serif text-2xl font-medium text-[#0B2533] mt-1">
              From sequence to insight
            </h3>
            <p className="text-sm text-[#5B6F7A] mt-1">
              Three small steps take you from a FASTA sequence to a shareable research result.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          {WORKFLOW_STEPS.map((step) => (
            <Link
              key={step.num}
              to={step.to}
              className="group p-5 rounded-2xl border border-[#E1E9EA] bg-[#FAFDFD] hover:bg-white hover:border-[#B5E8DD] hover:shadow-sm transition-all flex items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <span className="text-xs font-mono font-bold text-[#0E8B7C] bg-[#DDF3EE] border border-[#B5E8DD] px-2.5 py-1 rounded-lg shrink-0">
                  {step.num}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#0B2533] group-hover:text-[#0E8B7C] transition-colors">
                    {step.title}
                  </div>
                  <div className="text-xs text-[#5B6F7A] mt-0.5 leading-relaxed">
                    {step.description}
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#8FA7B3] group-hover:text-[#0E8B7C] group-hover:translate-x-0.5 transition-all shrink-0" />
            </Link>
          ))}
        </div>
      </div>

      {/* Recent analyses list */}
      <div className="helix-card p-7">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h3 className="font-serif text-2xl font-medium text-[#0B2533]">Recent analyses</h3>
            <p className="text-sm text-[#5B6F7A] mt-0.5">
              Your latest validated protein submissions.
            </p>
          </div>
          <Link
            to="/history"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0E8B7C] hover:text-[#0B7A6D] transition-colors shrink-0"
          >
            <span>View all</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center text-sm text-[#5B6F7A]">
            <span className="w-5 h-5 border-2 border-[#0E8B7C] border-t-transparent rounded-full animate-spin mr-3" />
            Loading recent analyses...
          </div>
        ) : recentAnalyses.length > 0 ? (
          <div className="divide-y divide-[#EEF3F3]">
            {recentAnalyses.map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  if (item.status === 'completed') {
                    navigate(`/dashboard?jobId=${item.id}`);
                  }
                }}
                className={cn(
                  'py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-2 -mx-2 rounded-xl transition-colors',
                  item.status === 'completed'
                    ? 'hover:bg-[#F8FAFA] cursor-pointer'
                    : ''
                )}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0B2533] truncate">
                    {item.sequenceName}
                  </p>
                  <p className="text-xs font-mono text-[#5B6F7A] mt-0.5 truncate">{item.id}</p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className={getStatusClass(item.status)}>{item.status}</span>
                  <span className="text-xs text-[#5B6F7A] min-w-[110px] text-right">
                    {item.date}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-10 flex flex-col items-center justify-center text-center">
            <div className="p-3 bg-[#DDF3EE] rounded-2xl border border-[#B5E8DD] mb-3">
              <Activity className="w-6 h-6 text-[#0E8B7C]" />
            </div>
            <p className="text-sm font-medium text-[#0B2533]">No analyses yet</p>
            <p className="text-xs text-[#5B6F7A] mt-1 mb-4">
              Submit your first FASTA sequence to start tracking predictions here.
            </p>
            <Link
              to="/submit"
              className="px-4 py-2 bg-[#0E8B7C] hover:bg-[#0B7A6D] text-white rounded-xl text-xs font-semibold transition-colors"
            >
              Start a prediction
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

export default Overview;
