import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
} from 'recharts';
import { Activity, Download, Search, AlertCircle } from 'lucide-react';
import { cn } from '../utils/cn';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Dashboard Error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="helix-card p-8 flex flex-col items-center justify-center text-center max-w-md mx-auto mt-12">
          <div className="p-3 rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] mb-4">
            <AlertCircle className="w-10 h-10 text-[#E11D48]" />
          </div>
          <h3 className="font-serif text-xl font-medium text-[#0B2533] mb-2">Something went wrong</h3>
          <p className="text-sm text-[#5B6F7A]">
            {this.state.error?.message || "An unexpected error occurred while rendering the dashboard."}
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

const getAspectCode = (namespace) => {
  const ns = (namespace || '').toLowerCase().replace(/\s+/g, '_');
  if (ns.includes('molecular') || ns === 'mf') return 'MF';
  if (ns.includes('biological') || ns === 'bp') return 'BP';
  if (ns.includes('cellular') || ns === 'cc') return 'CC';
  return 'GO';
};

const getAspectBadgeClass = (namespace) => {
  const code = getAspectCode(namespace);
  if (code === 'MF') return 'bg-[#DDF3EE] text-[#0F766E] border-[#B5E8DD]';
  if (code === 'BP') return 'bg-[#FEF6E6] text-[#8A5A0B] border-[#F2DFB5]';
  if (code === 'CC') return 'bg-[#EBF2FE] text-[#2F6FDB] border-[#C9DCFA]';
  return 'bg-[#F3F7F7] text-[#5B6F7A] border-[#E1E9EA]';
};

const DashboardContent = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const jobIdParam = searchParams.get('jobId');

  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [aspectFilter, setAspectFilter] = useState('ALL');
  const [noHistory, setNoHistory] = useState(false);

  useEffect(() => {
    const fetchResults = async () => {
      if (!jobIdParam) {
        setLoading(true);
        try {
          const resHistory = await api.getHistory();
          const historyData = resHistory.data || [];
          if (historyData.length > 0) {
            // Navigate to the latest prediction
            navigate(`/dashboard?jobId=${historyData[0].id}`, { replace: true });
          } else {
            setNoHistory(true);
            setLoading(false);
          }
        } catch (err) {
          console.error("Failed to load history for default dashboard:", err);
          setNoHistory(true);
          setLoading(false);
        }
        return;
      }

      setNoHistory(false);
      setLoading(true);
      try {
        const res = await api.getResults(jobIdParam);

        // Normalize data to handle both backend formats and avoid undefined errors
        const data = res.data || {};
        const normalizedResults = {
          jobId: data.job_id || data.jobId || jobIdParam,
          sequenceName: data.sequence_name || data.sequenceId || 'Unknown',
          status: data.status || 'Completed',
          inferenceMode: data.inference_mode || '',
          message: data.message || '',
          goTerms: Array.isArray(data.go_terms)
            ? data.go_terms.map((term) => ({
                id: term.go_id || term.id || 'Unknown',
                name: term.term_name || term.name || 'Unknown',
                namespace: term.namespace || 'Unknown',
                confidence:
                  typeof term.confidence === 'number'
                    ? term.confidence
                    : parseFloat(term.confidence) || 0,
              }))
            : Array.isArray(data.goTerms)
            ? data.goTerms
            : [],
        };

        setResults(normalizedResults);
      } catch (err) {
        console.error("API Error:", err);
        setError('Failed to load results. Please try again later.');
      } finally {
        setLoading(false);
      }
    };

    fetchResults();
  }, [jobIdParam, navigate]);

  if (noHistory) {
    return (
      <div className="helix-card p-10 flex flex-col items-center justify-center text-center max-w-md mx-auto mt-12 space-y-4">
        <div className="p-3.5 bg-[#DDF3EE] rounded-2xl border border-[#B5E8DD]">
          <Activity className="w-9 h-9 text-[#0E8B7C]" />
        </div>
        <h3 className="font-serif text-2xl font-medium text-[#0B2533]">No Predictions Yet</h3>
        <p className="text-sm text-[#5B6F7A] leading-relaxed">
          You haven't submitted any protein sequences for prediction. Submit a sequence first to view the dashboard.
        </p>
        <button
          onClick={() => navigate('/submit')}
          className="mt-2 px-6 py-3 bg-[#0E8B7C] hover:bg-[#0B7A6D] text-white rounded-2xl text-sm font-semibold shadow-[0_10px_24px_rgba(14,139,124,0.24)] transition-all focus:outline-none focus:ring-2 focus:ring-[#0E8B7C]"
        >
          Submit Protein Sequence
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="h-full flex flex-col items-center justify-center space-y-4 pt-20">
        <div className="relative">
          <div className="w-16 h-16 border-4 border-[#DDF3EE] border-t-[#0E8B7C] rounded-full animate-spin"></div>
          <Activity className="w-6 h-6 text-[#0E8B7C] absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        </div>
        <p className="text-sm font-medium text-[#5B6F7A] animate-pulse">
          Analyzing sequence and predicting GO terms...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="helix-card p-8 flex flex-col items-center justify-center text-center max-w-md mx-auto mt-12">
        <div className="p-3 rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] mb-4">
          <AlertCircle className="w-10 h-10 text-[#E11D48]" />
        </div>
        <h3 className="font-serif text-xl font-medium text-[#0B2533] mb-2">Error Loading Results</h3>
        <p className="text-sm text-[#5B6F7A]">{error}</p>
      </div>
    );
  }

  if (!results || !results.goTerms || results.goTerms.length === 0) {
    return (
      <div className="helix-card p-8 flex flex-col items-center justify-center text-center max-w-md mx-auto mt-12">
        <div className="p-3 rounded-2xl bg-[#F3F7F7] border border-[#E1E9EA] mb-4">
          <AlertCircle className="w-10 h-10 text-[#5B6F7A]" />
        </div>
        <h3 className="font-serif text-xl font-medium text-[#0B2533] mb-2">No Data Available</h3>
        <p className="text-sm text-[#5B6F7A]">We couldn't find any GO terms for this prediction.</p>
      </div>
    );
  }

  const filteredTerms = results.goTerms.filter((term) => {
    const matchesSearch =
      (term.name && term.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (term.id && term.id.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesAspect =
      aspectFilter === 'ALL' || getAspectCode(term.namespace) === aspectFilter;
    return matchesSearch && matchesAspect;
  });

  // Compute average confidence from loaded GO terms
  const averageConfidencePct =
    results.goTerms.length > 0
      ? (results.goTerms.reduce((acc, term) => acc + (Number(term.confidence) || 0), 0) /
          results.goTerms.length) *
        100
      : 0;

  // Results saved before the model fix used "real"/"numpy_fallback" (or nothing) and were
  // mostly composition heuristics, so mark them instead of presenting them as model output.
  const CURRENT_MODES = ['esm2_head', 'precomputed_v4', 'homology_transfer', 'composition_fallback'];
  const isLegacy = !results.inferenceMode
    .split('+')
    .every((part) => CURRENT_MODES.includes(part));
  const isHeuristic = isLegacy || results.inferenceMode === 'composition_fallback';
  const bannerMessage = isLegacy
    ? 'Old result from before the model fix (not produced by the trained model). Submit the sequence again for a real prediction.'
    : results.message;

  // Per-ontology summary: how many terms fall in each ontology and how confident they are.
  // The share of terms is NOT a score: BP always has the most terms in Gene Ontology.
  const ontologySummary = ['Molecular Function', 'Biological Process', 'Cellular Component'].map(
    (namespace) => {
      const code = getAspectCode(namespace);
      const terms = results.goTerms.filter((t) => getAspectCode(t.namespace) === code);
      const count = terms.length;
      const share = results.goTerms.length ? Math.round((count / results.goTerms.length) * 100) : 0;
      const avg = count
        ? terms.reduce((acc, t) => acc + (Number(t.confidence) || 0), 0) / count
        : 0;
      const top = count ? Math.max(...terms.map((t) => Number(t.confidence) || 0)) : 0;
      return { namespace, code, count, share, avg, top };
    }
  );

  // Circular ring geometry
  const ringRadius = 40;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedPct = Math.min(100, Math.max(0, averageConfidencePct));
  const ringOffset = ringCircumference * (1 - clampedPct / 100);

  // Prepare data for bar chart (top 15 by confidence for readability; table & CSV show all terms)
  const chartData = [...results.goTerms]
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 15)
    .map((term) => ({
      name: term.name || term.id,
      fullName: term.name,
      confidence: Math.round(term.confidence * 100),
      id: term.id,
      aspect: getAspectCode(term.namespace),
    }));

  const handleExportCsv = () => {
    if (!results || !results.goTerms) return;

    // Create CSV header
    const headers = ['GO ID', 'Term Name', 'Namespace', 'Confidence'];
    const rows = results.goTerms.map((term) => [
      term.id,
      `"${(term.name || '').replace(/"/g, '""')}"`, // escape quotes in name
      term.namespace,
      (term.confidence || 0).toFixed(4),
    ]);

    const csvContent = [headers, ...rows].map((e) => e.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `prediction_${results.jobId}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const TEAL_MINT_SCALE = [
    '#0E8B7C',
    '#109686',
    '#14A392',
    '#1BAE9C',
    '#24BAA8',
    '#2DD4BF',
    '#2F6FDB',
  ];

  const getBarColor = (index, total) => {
    if (total <= 1) return '#0E8B7C';
    const idx = Math.min(
      Math.floor((index / (total - 1)) * (TEAL_MINT_SCALE.length - 1)),
      TEAL_MINT_SCALE.length - 1
    );
    return TEAL_MINT_SCALE[idx];
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Dark teal gradient banner */}
      <div className="helix-hero-gradient rounded-[24px] p-7 md:p-9 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative overflow-hidden shadow-[0_14px_34px_rgba(11,37,51,0.14)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 w-72 h-72 rounded-full border border-white/[0.08]"
        />
        <div className="relative z-10 min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/10 border border-white/15 text-[#5EEAD4]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2DD4BF]" />
              {results.status}
            </span>
            <span className="text-xs font-mono text-[#B7CDD4] tracking-wide">
              Job ID: <span className="text-white">{results.jobId}</span>
            </span>
          </div>
          <h2 className="font-serif text-[30px] md:text-[36px] font-medium text-white leading-tight tracking-tight mt-3 truncate">
            {results.sequenceName}
          </h2>
          <p className="text-sm text-[#B7CDD4] mt-1.5">
            {results.goTerms.length} Gene Ontology terms predicted
          </p>
          {bannerMessage && (
            <p
              className={cn(
                'text-xs mt-2 max-w-xl',
                isHeuristic ? 'text-[#FCD34D] font-semibold' : 'text-[#B7CDD4]'
              )}
            >
              {bannerMessage}
            </p>
          )}
        </div>

        {/* Circular average confidence ring */}
        <div className="relative z-10 flex items-center gap-5 shrink-0">
          <div className="relative w-[104px] h-[104px] flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="rgba(255, 255, 255, 0.14)"
                strokeWidth="7"
              />
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="#5EEAD4"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-lg font-bold text-white leading-none">
                {averageConfidencePct.toFixed(1)}%
              </span>
              <span className="text-[9px] uppercase tracking-[0.14em] text-[#B7CDD4] mt-1">
                Avg score
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart Section */}
        <div className="lg:col-span-2 helix-card p-7 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <p className="helix-eyebrow">CONFIDENCE DISTRIBUTION</p>
              <h2 className="font-serif text-2xl font-medium text-[#0B2533] mt-1 flex items-center gap-2">
                Top Predicted Functions (Confidence %)
              </h2>
            </div>
          </div>

          <div className="flex-1 min-h-[340px]">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 15, left: -20, bottom: 65 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EDF2F2" vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="#5B6F7A"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    angle={-42}
                    textAnchor="end"
                    interval={0}
                    height={70}
                  />
                  <YAxis
                    stroke="#5B6F7A"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, 100]}
                    tickFormatter={(val) => `${val}%`}
                  />
                  <RechartsTooltip
                    cursor={{ fill: '#EFF4F4', opacity: 0.7 }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E1E9EA',
                      borderRadius: '14px',
                      color: '#0B2533',
                      boxShadow: '0 10px 25px rgba(11, 37, 51, 0.08)',
                    }}
                    itemStyle={{ color: '#0E8B7C', fontWeight: 600 }}
                    formatter={(value) => [`${value}%`, 'Confidence']}
                    labelFormatter={(label, payload) => payload?.[0]?.payload?.fullName || label}
                  />
                  <Bar dataKey="confidence" radius={[6, 6, 0, 0]} maxBarSize={44}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={getBarColor(index, chartData.length)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-[#5B6F7A] text-sm">
                No chart data available
              </div>
            )}
          </div>
        </div>

        {/* Summary Stats */}
        <div className="space-y-6">
          <div className="helix-card p-7 flex items-start justify-between gap-4">
            <div>
              <p className="helix-eyebrow">ANNOTATION VOLUME</p>
              <h3 className="text-sm font-medium text-[#5B6F7A] mt-2">Total Terms Predicted</h3>
              <p className="font-mono text-4xl font-bold text-[#0B2533] mt-1">
                {results.goTerms.length}
              </p>
            </div>
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center justify-center px-4 py-2.5 bg-white hover:bg-[#EFF4F4] text-[#0B2533] border border-[#DCE5E6] rounded-2xl transition-colors text-xs font-semibold shadow-xs shrink-0"
            >
              <Download className="w-4 h-4 mr-1.5 text-[#0E8B7C]" />
              Export CSV
            </button>
          </div>

          <div className="helix-card p-7">
            <p className="helix-eyebrow">ASPECT BREAKDOWN</p>
            <h3 className="font-serif text-xl font-medium text-[#0B2533] mt-1 mb-1">
              Share of Predicted Terms
            </h3>
            <p className="text-xs text-[#5B6F7A] mb-5">
              Bar = share of terms per ontology (BP naturally has the most GO terms). It is not an
              accuracy score; see the average and top confidence for each ontology.
            </p>
            <div className="space-y-4">
              {ontologySummary.map(({ namespace, count, share: percentage, avg, top }) => {
                return (
                  <div key={namespace}>
                    <div className="flex justify-between text-sm mb-1.5">
                      <span className="text-[#0B2533] font-medium">{namespace}</span>
                      <span className="text-[#5B6F7A] font-mono text-xs font-semibold">
                        {count} terms · {percentage}%
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] text-[#5B6F7A] font-mono mb-1.5">
                      <span>avg conf {Math.round(avg * 100)}%</span>
                      <span>top {Math.round(top * 100)}%</span>
                    </div>
                    <div className="w-full bg-[#E3ECEC] rounded-full h-1.5 overflow-hidden">
                      <div
                        className={cn(
                          'h-1.5 rounded-full transition-all',
                          namespace === 'Molecular Function'
                            ? 'bg-[#0E8B7C]'
                            : namespace === 'Biological Process'
                            ? 'bg-[#D99A3D]'
                            : 'bg-[#2F6FDB]'
                        )}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="helix-card overflow-hidden">
        <div className="p-7 border-b border-[#E1E9EA] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="helix-eyebrow">GENE ONTOLOGY TERMS</p>
            <h2 className="font-serif text-2xl font-medium text-[#0B2533] mt-1">
              Detailed GO Terms
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                <Search className="w-4 h-4 text-[#8FA7B3]" />
              </div>
              <input
                type="text"
                placeholder="Search terms or IDs..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full sm:w-64 h-11 pl-10 pr-4 bg-white border border-[#DCE5E6] rounded-xl text-sm text-[#0B2533] placeholder-[#8FA7B3] focus:outline-none focus:ring-2 focus:ring-[#0E8B7C]/20 focus:border-[#0E8B7C] transition-all"
              />
            </div>

            {/* Display-only local aspect filter chips */}
            <div className="inline-flex items-center gap-1.5">
              {[
                { key: 'ALL', label: 'All' },
                { key: 'MF', label: 'MF' },
                { key: 'BP', label: 'BP' },
                { key: 'CC', label: 'CC' },
              ].map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setAspectFilter(chip.key)}
                  className={cn(
                    'h-10 px-3.5 rounded-xl text-xs font-semibold transition-all border',
                    aspectFilter === chip.key
                      ? 'bg-[#0E8B7C] text-white border-[#0E8B7C] shadow-xs'
                      : 'bg-white text-[#5B6F7A] border-[#DCE5E6] hover:text-[#0B2533] hover:bg-[#F3F7F7]'
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F3F7F7] border-b border-[#E1E9EA] text-[11px] uppercase tracking-[0.12em] text-[#5B6F7A] font-semibold">
                <th className="px-7 py-4">GO ID</th>
                <th className="px-7 py-4">Aspect</th>
                <th className="px-7 py-4">Term Name</th>
                <th className="px-7 py-4">Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F3]">
              {filteredTerms.length > 0 ? (
                filteredTerms.map((term, idx) => (
                  <tr key={idx} className="hover:bg-[#F8FAFA] transition-colors">
                    <td className="px-7 py-4 whitespace-nowrap text-sm font-mono text-[#2F6FDB] font-medium">
                      {term.id}
                    </td>
                    <td className="px-7 py-4 whitespace-nowrap text-sm">
                      <span
                        className={cn(
                          'inline-flex items-center px-2.5 py-1 rounded-full border text-xs font-semibold',
                          getAspectBadgeClass(term.namespace)
                        )}
                      >
                        {getAspectCode(term.namespace)}
                      </span>
                    </td>
                    <td className="px-7 py-4 text-sm text-[#0B2533]">{term.name}</td>
                    <td className="px-7 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="w-24 bg-[#E3ECEC] rounded-full h-1.5 hidden sm:block overflow-hidden">
                          <div
                            className="bg-[#0E8B7C] h-1.5 rounded-full"
                            style={{ width: `${Math.min(100, Math.max(0, term.confidence * 100))}%` }}
                          />
                        </div>
                        <span className="text-sm text-[#0B2533] font-mono font-medium w-11 text-right">
                          {Math.round(term.confidence * 100)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" className="px-7 py-12 text-center text-[#5B6F7A] text-sm">
                    No terms found matching your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const ResultsDashboard = () => {
  return (
    <ErrorBoundary>
      <DashboardContent />
    </ErrorBoundary>
  );
};

export default ResultsDashboard;
