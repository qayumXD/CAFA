import { useEffect, useState } from 'react';
import mockApi from '../services/api';
import { Clock, CheckCircle2, XCircle, ChevronRight, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../utils/cn';

const PredictionHistory = () => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const fetchHistory = async () => {
      setLoading(true);
      try {
        const res = await mockApi.getHistory();
        setHistory(res.data);
      } catch (err) {
        console.error("Failed to load history", err);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, []);

  const getStatusIcon = (status) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="w-4 h-4 text-[#0F9F6E] mr-2" />;
      case 'pending':
        return <Clock className="w-4 h-4 text-[#D99A3D] mr-2" />;
      case 'failed':
        return <XCircle className="w-4 h-4 text-[#E11D48] mr-2" />;
      default:
        return null;
    }
  };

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

  const filteredHistory = history.filter(
    (item) =>
      item.sequenceName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <p className="helix-eyebrow">REPRODUCIBLE ARCHIVE</p>
        <h2 className="font-serif text-3xl font-medium text-[#0B2533] tracking-tight mt-1.5">
          Prediction History
        </h2>
        <p className="text-sm text-[#5B6F7A] mt-1.5">
          View your past protein function predictions and their status.
        </p>
      </div>

      <div className="helix-card overflow-hidden">
        <div className="p-6 md:px-7 border-b border-[#E1E9EA] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <Search className="w-4 h-4 text-[#8FA7B3]" />
            </div>
            <input
              type="text"
              placeholder="Search by ID or name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-11 pl-10 pr-4 bg-white border border-[#DCE5E6] rounded-xl text-sm text-[#0B2533] placeholder-[#8FA7B3] focus:outline-none focus:ring-2 focus:ring-[#0E8B7C]/20 focus:border-[#0E8B7C] transition-all"
            />
          </div>
          <span className="text-xs font-mono text-[#5B6F7A]">
            {filteredHistory.length} {filteredHistory.length === 1 ? 'result' : 'results'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left border-collapse table-fixed">
            <colgroup>
              <col className="w-[26%]" />
              <col className="w-[26%]" />
              <col className="w-[20%]" />
              <col className="w-[14%]" />
              <col className="w-[14%]" />
            </colgroup>
            <thead>
              <tr className="bg-[#F3F7F7] border-b border-[#E1E9EA] text-[11px] uppercase tracking-[0.12em] text-[#5B6F7A] font-semibold">
                <th className="px-7 py-4 whitespace-nowrap">Job ID</th>
                <th className="px-7 py-4 whitespace-nowrap">Sequence Name</th>
                <th className="px-7 py-4 whitespace-nowrap">Date Submitted</th>
                <th className="px-7 py-4 whitespace-nowrap">Status</th>
                <th className="px-7 py-4 whitespace-nowrap text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3F3]">
              {loading ? (
                <tr>
                  <td colSpan="5" className="px-7 py-14 text-center">
                    <div className="inline-flex items-center text-sm text-[#5B6F7A]">
                      <span className="w-5 h-5 border-2 border-[#0E8B7C] border-t-transparent rounded-full animate-spin mr-3"></span>
                      Loading history...
                    </div>
                  </td>
                </tr>
              ) : filteredHistory.length > 0 ? (
                filteredHistory.map((job) => (
                  <tr key={job.id} className="hover:bg-[#F8FAFA] transition-colors group">
                    <td
                      className="px-7 py-4 whitespace-nowrap text-sm font-mono text-[#2F6FDB] font-medium truncate"
                      title={job.id}
                    >
                      {job.id}
                    </td>
                    <td
                      className="px-7 py-4 whitespace-nowrap text-sm font-semibold text-[#0B2533] truncate"
                      title={job.sequenceName}
                    >
                      {job.sequenceName}
                    </td>
                    <td className="px-7 py-4 whitespace-nowrap text-sm text-[#5B6F7A]">
                      {job.date}
                    </td>
                    <td className="px-7 py-4 whitespace-nowrap text-sm">
                      <span className={cn(getStatusClass(job.status), '[&>svg]:hidden')}>
                        {getStatusIcon(job.status)}
                        {job.status}
                      </span>
                    </td>
                    <td className="px-7 py-4 whitespace-nowrap text-right text-sm font-semibold">
                      <button
                        onClick={() => navigate(`/dashboard?jobId=${job.id}`)}
                        disabled={job.status !== 'completed'}
                        className={cn(
                          'inline-flex items-center transition-colors',
                          job.status === 'completed'
                            ? 'text-[#0E8B7C] hover:text-[#0B7A6D]'
                            : 'text-[#8FA7B3] cursor-not-allowed'
                        )}
                      >
                        View Results
                        <ChevronRight
                          className={cn(
                            'w-4 h-4 ml-1 transition-transform',
                            job.status === 'completed' && 'group-hover:translate-x-0.5'
                          )}
                        />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="px-7 py-14 text-center text-[#5B6F7A] text-sm">
                    No prediction history found.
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

export default PredictionHistory;
