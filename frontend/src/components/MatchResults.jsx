import React, { useState } from 'react';
import toast from 'react-hot-toast';
import axios from 'axios';
import {
  CheckCircle, AlertCircle, XCircle, Check, X, Flag,
  Download, GitMerge, Filter, Info
} from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const ACTION_CONFIG = {
  auto_merge:    { label: 'Auto Merge',    badgeClass: 'badge-green',  desc: '≥ 90% confidence' },
  human_review:  { label: 'Human Review',  badgeClass: 'badge-yellow', desc: '75–89% confidence' },
  keep_separate: { label: 'Keep Separate', badgeClass: 'badge-gray',   desc: '< 75% confidence' },
};

const LAYER_CONFIG = {
  exact:     { label: 'Exact',    color: 'text-purple-600 bg-purple-50' },
  fuzzy:     { label: 'Fuzzy',    color: 'text-blue-600 bg-blue-50' },
  attribute: { label: 'Attribute',color: 'text-orange-600 bg-orange-50' },
  semantic:  { label: 'Semantic', color: 'text-emerald-600 bg-emerald-50' },
};

export default function MatchResults({ matches, materials, onValidationChange }) {
  const [filter, setFilter]   = useState('all');
  const [loading, setLoading] = useState({});
  const [localMatches, setLocalMatches] = useState(matches);

  // Keep local state in sync with parent prop changes
  React.useEffect(() => { setLocalMatches(matches); }, [matches]);

  const handleValidate = async (matchId, action) => {
    setLoading(l => ({ ...l, [matchId]: true }));
    try {
      await axios.post(`${API_URL}/api/validate-match`, { matchId, action });
      const statusMap = { approve: 'approved', reject: 'rejected', flag: 'flagged' };
      const updated = localMatches.map(m =>
        m.id === matchId ? { ...m, status: statusMap[action] } : m
      );
      setLocalMatches(updated);
      onValidationChange?.(updated);
      toast.success(`Match ${action}d`);
    } catch (err) {
      toast.error('Action failed: ' + (err.response?.data?.error || err.message));
    } finally {
      setLoading(l => ({ ...l, [matchId]: false }));
    }
  };

  const handleExport = async (format = 'json') => {
    try {
      const res = await axios.get(`${API_URL}/api/export-mapping?format=${format}&status=all`, {
        responseType: 'blob'
      });
      const url = URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `material_mapping.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported as ${format.toUpperCase()}`);
    } catch (err) {
      toast.error('Export failed');
    }
  };

  const filtered = localMatches.filter((m) => {
    if (filter === 'all') return true;
    if (filter === 'human_review') {
      return m.action === 'human_review' || m.action === 'flag_for_review';
    }
    return m.action === filter;
  });

  const counts = {
    all: localMatches.length,
    auto_merge: localMatches.filter(m => m.action === 'auto_merge').length,
    human_review: localMatches.filter(m => ['human_review', 'flag_for_review'].includes(m.action)).length,
    keep_separate: localMatches.filter(m => m.action === 'keep_separate').length,
  };

  if (localMatches.length === 0) {
    return (
      <div className="text-center py-20 text-gray-400">
        <GitMerge className="w-16 h-16 mx-auto mb-4 opacity-30" />
        <p className="text-lg font-medium">No matches yet — upload a CSV to trigger matching</p>
      </div>
    );
  }

  return (
    <div className="animate-slide-up space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <GitMerge className="w-6 h-6 text-blue-600" />
            Match Results
          </h2>
          <p className="text-gray-500 text-sm mt-1">
            {localMatches.length} potential matches · {counts.auto_merge} auto-merge · {counts.human_review} need review
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => handleExport('json')} className="btn-secondary flex items-center gap-2 text-sm">
            <Download className="w-4 h-4" /> JSON
          </button>
          <button onClick={() => handleExport('csv')} className="btn-secondary flex items-center gap-2 text-sm">
            <Download className="w-4 h-4" /> CSV
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-4 mb-6">
        {[
          { value: 'all', label: 'All Matches', count: localMatches.length },
          { value: 'auto_merge', label: '✅ Auto-Merge', count: localMatches.filter(m => m.action === 'auto_merge').length },
          { value: 'human_review', label: '⚠️ Needs Review', count: localMatches.filter(m => ['human_review', 'flag_for_review'].includes(m.action)).length },
          { value: 'keep_separate', label: '❌ Keep Separate', count: localMatches.filter(m => m.action === 'keep_separate').length }
        ].map((tab) => (
          <button
            key={tab.value}
            onClick={() => setFilter(tab.value)}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              filter === tab.value
                ? 'bg-blue-600 text-white'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse bg-white rounded-lg shadow">
            <thead>
              <tr className="bg-gray-100">
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Material 1</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Material 2</th>
                <th className="px-4 py-3 text-center font-semibold text-gray-700">Score</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Layer</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Reason</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Status</th>
                <th className="px-4 py-3 text-center font-semibold text-gray-700">Validate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((match, idx) => {
                const isValidated = ['approved', 'rejected', 'flagged'].includes(match.status);
                const isValidating = loading[match.id];
                return (
                  <tr key={idx} className="border-t hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-blue-600">{match.material1_code}</div>
                      <div className="text-sm text-gray-600">{match.material1_desc}</div>
                      <div className="text-xs text-gray-500">{match.material1_cpse}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-blue-600">{match.material2_code}</div>
                      <div className="text-sm text-gray-600">{match.material2_desc}</div>
                      <div className="text-xs text-gray-500">{match.material2_cpse}</div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className={`font-bold text-lg ${
                        match.match_score >= 0.95 ? 'text-green-600' :
                        match.match_score >= 0.85 ? 'text-yellow-600' :
                        match.match_score >= 0.70 ? 'text-orange-600' :
                        'text-red-600'
                      }`}>
                        {(match.match_score * 100).toFixed(0)}%
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${
                            match.match_score >= 0.95 ? 'bg-green-600' :
                            match.match_score >= 0.85 ? 'bg-yellow-600' :
                            match.match_score >= 0.70 ? 'bg-orange-600' :
                            'bg-red-600'
                          }`}
                          style={{ width: `${match.match_score * 100}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-1 rounded text-xs font-medium bg-purple-100 text-purple-800">
                        {match.layer?.toUpperCase() || 'N/A'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {match.match_reason || match.reason}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-3 py-1 rounded text-sm font-medium ${
                        match.action === 'auto_merge'
                          ? 'bg-green-100 text-green-800'
                          : match.action === 'human_review'
                          ? 'bg-yellow-100 text-yellow-800'
                          : match.action === 'flag_for_review'
                          ? 'bg-orange-100 text-orange-800'
                          : 'bg-gray-100 text-gray-800'
                      }`}>
                        {match.action?.replace(/_/g, ' ').toUpperCase() || 'KEEP SEPARATE'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {!isValidated && match.action !== 'keep_separate' ? (
                        <div className="flex gap-1.5 justify-center">
                          <button
                            onClick={() => handleValidate(match.id, 'approve')}
                            disabled={isValidating}
                            title="Approve"
                            className="p-1.5 rounded-lg bg-green-100 hover:bg-green-200 text-green-700 transition-colors disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleValidate(match.id, 'reject')}
                            disabled={isValidating}
                            title="Reject"
                            className="p-1.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-700 transition-colors disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleValidate(match.id, 'flag')}
                            disabled={isValidating}
                            title="Flag for review"
                            className="p-1.5 rounded-lg bg-yellow-100 hover:bg-yellow-200 text-yellow-700 transition-colors disabled:opacity-50"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : isValidated ? (
                        <span className="text-xs text-gray-400 block text-center">Done</span>
                      ) : (
                        <span className="text-xs text-gray-400 block text-center">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-gray-100 text-sm text-gray-500 bg-gray-50">
          Showing {filtered.length} matches
        </div>
      </div>
    </div>
  );
}
