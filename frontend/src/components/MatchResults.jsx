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

  const tabs = ['all', 'auto_merge', 'human_review', 'keep_separate'];
  const filtered = filter === 'all'
    ? localMatches
    : localMatches.filter(m => m.action === filter);

  const counts = {
    all: localMatches.length,
    auto_merge: localMatches.filter(m => m.action === 'auto_merge').length,
    human_review: localMatches.filter(m => m.action === 'human_review').length,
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

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {tabs.map(tab => {
          const cfg = tab === 'all' ? null : ACTION_CONFIG[tab];
          return (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`card text-left transition-all hover:shadow-lg ${
                filter === tab ? 'ring-2 ring-blue-500 shadow-lg' : ''
              }`}
            >
              <p className="text-3xl font-black text-gray-900">{counts[tab]}</p>
              <p className="text-sm font-semibold text-gray-600 mt-1 capitalize">
                {tab === 'all' ? 'Total Matches' : cfg?.label}
              </p>
              {cfg && <p className="text-xs text-gray-400 mt-0.5">{cfg.desc}</p>}
            </button>
          );
        })}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 overflow-x-auto">
        {tabs.map(tab => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-all ${
              filter === tab ? 'tab-active' : 'tab-inactive'
            }`}
          >
            {tab === 'all' ? 'All' : ACTION_CONFIG[tab]?.label}
            <span className="ml-2 bg-black/10 text-xs px-1.5 py-0.5 rounded-full">{counts[tab]}</span>
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Material 1</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Material 2</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Score</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Layer</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Action</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Reason</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Status</th>
                <th className="px-4 py-3 text-center font-semibold text-gray-700">Validate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((match, idx) => {
                const score = match.match_score ?? match.score ?? 0;
                const pct = Math.round(score * 100);
                const actionCfg = ACTION_CONFIG[match.action] || ACTION_CONFIG.keep_separate;
                const layerCfg = LAYER_CONFIG[match.layer] || LAYER_CONFIG.fuzzy;
                const isValidated = ['approved', 'rejected', 'flagged'].includes(match.status);
                const isValidating = loading[match.id];

                return (
                  <tr key={idx} className={`hover:bg-blue-50/30 transition-colors ${
                    match.status === 'approved' ? 'bg-green-50/30' :
                    match.status === 'rejected' ? 'bg-red-50/30' :
                    match.status === 'flagged'  ? 'bg-yellow-50/30' : ''
                  }`}>
                    {/* Material 1 */}
                    <td className="px-4 py-3 max-w-[200px]">
                      <p className="font-mono font-bold text-blue-700 text-xs">{match.material1_code}</p>
                      <p className="text-gray-700 text-xs truncate" title={match.material1_desc}>{match.material1_desc}</p>
                      {match.material1_cpse && <span className="badge-blue text-[10px] mt-0.5">{match.material1_cpse}</span>}
                    </td>
                    {/* Material 2 */}
                    <td className="px-4 py-3 max-w-[200px]">
                      <p className="font-mono font-bold text-indigo-700 text-xs">{match.material2_code}</p>
                      <p className="text-gray-700 text-xs truncate" title={match.material2_desc}>{match.material2_desc}</p>
                      {match.material2_cpse && <span className="badge-blue text-[10px] mt-0.5">{match.material2_cpse}</span>}
                    </td>
                    {/* Score */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {pct >= 90 ? <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
                          : pct >= 75 ? <AlertCircle className="w-4 h-4 text-yellow-500 flex-shrink-0" />
                          : <XCircle className="w-4 h-4 text-gray-400 flex-shrink-0" />}
                        <span className={`font-black text-base ${
                          pct >= 90 ? 'text-green-700' :
                          pct >= 75 ? 'text-yellow-700' : 'text-gray-600'
                        }`}>{pct}%</span>
                      </div>
                      <div className="h-1.5 bg-gray-200 rounded-full mt-1 w-16">
                        <div
                          className={`h-full rounded-full ${
                            pct >= 90 ? 'bg-green-500' :
                            pct >= 75 ? 'bg-yellow-500' : 'bg-gray-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                    {/* Layer */}
                    <td className="px-4 py-3">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${layerCfg.color}`}>
                        {layerCfg.label}
                      </span>
                    </td>
                    {/* Action */}
                    <td className="px-4 py-3">
                      <span className={actionCfg.badgeClass}>{actionCfg.label}</span>
                    </td>
                    {/* Reason */}
                    <td className="px-4 py-3 text-xs text-gray-600 max-w-[180px]">
                      <span title={match.match_reason || match.reason}
                            className="line-clamp-2">
                        {match.match_reason || match.reason || '—'}
                      </span>
                    </td>
                    {/* Status */}
                    <td className="px-4 py-3">
                      {match.status === 'approved' && <span className="badge-green">Approved</span>}
                      {match.status === 'rejected' && <span className="badge-red">Rejected</span>}
                      {match.status === 'flagged'  && <span className="badge-yellow">Flagged</span>}
                      {match.status === 'pending'  && <span className="badge-gray">Pending</span>}
                    </td>
                    {/* Validate */}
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
                        <span className="text-xs text-gray-400">Done</span>
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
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
