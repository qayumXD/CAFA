import { useEffect, useState } from 'react';
import backendApi from '../services/api';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Activity, AlertCircle, ChartColumn, Sparkles, Target } from 'lucide-react';

const ASPECT_STYLE = {
  MF: { bar: '#0E8B7C', text: 'text-[#0E8B7C]', track: 'bg-[#0E8B7C]' },
  BP: { bar: '#D99A3D', text: 'text-[#8A5A0B]', track: 'bg-[#D99A3D]' },
  CC: { bar: '#2F6FDB', text: 'text-[#2F6FDB]', track: 'bg-[#2F6FDB]' },
};

const formatMetric = (value, digits = 3) => {
  const n = Number(value);
  if (value === null || value === undefined || !Number.isFinite(n)) return '—';
  return n.toFixed(digits);
};

const clampPercent = (val) => {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, n * 100));
};

const Evaluation = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchStats = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await backendApi.getEvaluationStats();
        setStats(res.data || {});
      } catch (err) {
        console.error('Failed to load evaluation stats:', err);
        setError(err.response?.data?.msg || 'Failed to load evaluation statistics.');
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="h-full flex flex-col items-center justify-center space-y-4 pt-20">
        <div className="relative">
          <div className="w-16 h-16 border-4 border-[#DDF3EE] border-t-[#0E8B7C] rounded-full animate-spin"></div>
          <Activity className="w-6 h-6 text-[#0E8B7C] absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        </div>
        <p className="text-sm font-medium text-[#5B6F7A] animate-pulse">
          Loading evaluation metrics...
        </p>
      </div>
    );
  }

  if (error || !stats || stats.available === false) {
    return (
      <div className="helix-card p-8 flex flex-col items-center justify-center text-center max-w-md mx-auto mt-12">
        <div className="p-3 rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] mb-4">
          <AlertCircle className="w-10 h-10 text-[#E11D48]" />
        </div>
        <h3 className="font-serif text-xl font-medium text-[#0B2533] mb-2">
          Error Loading Evaluation
        </h3>
        <p className="text-sm text-[#5B6F7A]">
          {error || stats?.msg || 'Validation report is not available.'}
        </p>
      </div>
    );
  }

  const perAspect = Array.isArray(stats.per_aspect) ? stats.per_aspect : [];
  const comparison = Array.isArray(stats.comparison) ? [...stats.comparison].reverse() : [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <p className="helix-eyebrow">VALIDATED EVIDENCE</p>
        <h2 className="font-serif text-3xl font-medium text-[#0B2533] tracking-tight mt-1.5">
          Model Evaluation
        </h2>
        <p className="text-[#5B6F7A] mt-1.5 text-sm">
          {stats.model}: {stats.metric}
          {stats.validation_proteins ? ` on ${stats.validation_proteins.toLocaleString()} held-out proteins` : ''}
          {stats.train_proteins ? ` (trained on ${stats.train_proteins.toLocaleString()})` : ''}. Source:{' '}
          <span className="font-mono">{stats.source}</span>.
        </p>
      </div>

      {/* Headline cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="helix-hero-gradient rounded-[24px] p-7 text-white relative overflow-hidden shadow-[0_14px_34px_rgba(11,37,51,0.16)] flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5EEAD4]">
              Mean wFmax
            </p>
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-[#5EEAD4]">
              <Target className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-4xl font-bold text-white font-mono tracking-tight">
              {formatMetric(stats.mean_wfmax)}
            </p>
            <div className="w-full bg-white/15 rounded-full h-1.5 mt-4 overflow-hidden">
              <div
                className="bg-[#2DD4BF] h-1.5 rounded-full"
                style={{ width: `${clampPercent(stats.mean_wfmax)}%` }}
              />
            </div>
            {stats.target ? (
              <p className="text-xs text-[#B7CDD4] mt-2">Target {formatMetric(stats.target, 2)}</p>
            ) : null}
          </div>
        </div>

        <div className="helix-card p-7 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B6F7A]">
              Sequences Submitted
            </p>
            <div className="w-9 h-9 rounded-xl bg-[#DDF3EE] text-[#0E8B7C] flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-bold text-[#0B2533] font-mono mt-4">{stats.total_sequences ?? 0}</p>
          <p className="text-xs text-[#5B6F7A] mt-1">App usage, not part of the evaluation.</p>
        </div>

        <div className="helix-card p-7 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B6F7A]">
              Mean Confidence of Stored Results
            </p>
            <div className="w-9 h-9 rounded-xl bg-[#DDF3EE] text-[#0E8B7C] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-bold text-[#0B2533] font-mono mt-4">
            {formatMetric(stats.average_confidence)}
          </p>
          <p className="text-xs text-[#5B6F7A] mt-1">A confidence level, not an accuracy measure.</p>
        </div>
      </div>

      {/* Per-ontology metrics */}
      <div className="helix-card p-7">
        <p className="helix-eyebrow">PER ONTOLOGY</p>
        <h2 className="font-serif text-2xl font-medium text-[#0B2533] mt-1 mb-6">
          Fmax, Precision and Recall
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {perAspect.map((m) => {
            const style = ASPECT_STYLE[m.aspect] || ASPECT_STYLE.MF;
            return (
              <div key={m.aspect} className="bg-[#F8FAFA] border border-[#E1E9EA] rounded-2xl p-6">
                <div className="flex items-baseline justify-between mb-1">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5B6F7A]">
                    {m.name} ({m.aspect})
                  </p>
                </div>
                <p className={`text-3xl font-bold font-mono ${style.text}`}>{formatMetric(m.fmax)}</p>
                <p className="text-[11px] text-[#5B6F7A] mb-3">Fmax</p>
                <div className="w-full bg-[#E3ECEC] rounded-full h-1.5 overflow-hidden mb-4">
                  <div
                    className={`${style.track} h-1.5 rounded-full`}
                    style={{ width: `${clampPercent(m.fmax)}%` }}
                  />
                </div>
                <dl className="grid grid-cols-3 gap-2 text-xs font-mono">
                  <div>
                    <dt className="text-[#5B6F7A]">Precision</dt>
                    <dd className="text-[#0B2533] font-semibold">{formatMetric(m.precision)}</dd>
                  </div>
                  <div>
                    <dt className="text-[#5B6F7A]">Recall</dt>
                    <dd className="text-[#0B2533] font-semibold">{formatMetric(m.recall)}</dd>
                  </div>
                  <div>
                    <dt className="text-[#5B6F7A]">Threshold</dt>
                    <dd className="text-[#0B2533] font-semibold">{formatMetric(m.threshold, 2)}</dd>
                  </div>
                </dl>
              </div>
            );
          })}
        </div>
      </div>

      {/* Version comparison */}
      <div className="helix-card p-7 flex flex-col">
        <div className="mb-6">
          <p className="helix-eyebrow">MODEL VERSIONS</p>
          <h2 className="font-serif text-2xl font-medium text-[#0B2533] mt-1 flex items-center gap-2">
            <ChartColumn className="w-5 h-5 text-[#0E8B7C]" />
            wFmax by Version and Ontology
          </h2>
        </div>
        <div className="min-h-[320px]">
          {comparison.length > 0 ? (
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={comparison} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDF2F2" vertical={false} />
                <XAxis dataKey="model" stroke="#5B6F7A" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis
                  domain={[0, 0.7]}
                  stroke="#5B6F7A"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => Number(val).toFixed(1)}
                />
                <RechartsTooltip
                  cursor={{ fill: '#F3F7F7' }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E1E9EA',
                    borderRadius: '14px',
                    color: '#0B2533',
                    boxShadow: '0 10px 25px rgba(11, 37, 51, 0.08)',
                  }}
                  formatter={(value, name) => [Number(value).toFixed(3), name]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="MF" name="MF" fill={ASPECT_STYLE.MF.bar} radius={[4, 4, 0, 0]} />
                <Bar dataKey="BP" name="BP" fill={ASPECT_STYLE.BP.bar} radius={[4, 4, 0, 0]} />
                <Bar dataKey="CC" name="CC" fill={ASPECT_STYLE.CC.bar} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[320px] flex items-center justify-center text-[#5B6F7A] text-sm">
              No version comparison in the training report.
            </div>
          )}
        </div>
        {stats.caveat ? <p className="text-xs text-[#5B6F7A] mt-4">{stats.caveat}</p> : null}
      </div>
    </div>
  );
};

export default Evaluation;
