import React, { useState } from 'react';
import toast from 'react-hot-toast';
import axios from 'axios';
import {
  CheckCircle, XCircle, Check, X, Flag,
  Download, GitMerge, Filter
} from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function MatchResults({ matches, materials, onValidationChange }) {
  const [filter, setFilter]         = useState('all');
  const [loading, setLoading]       = useState({});
  const [localMatches, setLocalMatches] = useState(matches);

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
    } catch {
      toast.error('Export failed');
    }
  };

  const filtered = localMatches.filter(m => {
    if (filter === 'all') return true;
    if (filter === 'human_review') return m.action === 'human_review' || m.action === 'flag_for_review';
    return m.action === filter;
  });

  const counts = {
    all:           localMatches.length,
    auto_merge:    localMatches.filter(m => m.action === 'auto_merge').length,
    human_review:  localMatches.filter(m => ['human_review','flag_for_review'].includes(m.action)).length,
    keep_separate: localMatches.filter(m => m.action === 'keep_separate').length,
  };

  if (localMatches.length === 0) {
    return (
      <div className="text-center py-24">
        <GitMerge className="w-14 h-14 mx-auto mb-4 text-smoke" />
        <p className="text-fog" style={{ fontSize: 16 }}>
          No matches yet — upload a CSV to trigger matching
        </p>
      </div>
    );
  }

  return (
    <div className="animate-slide-up space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-paper-white font-medium flex items-center gap-2" style={{ fontSize: 28 }}>
            <GitMerge className="w-6 h-6 text-copper" />
            Match Results
          </h2>
          <p className="text-fog mt-1" style={{ fontSize: 14 }}>
            {localMatches.length} potential matches · {counts.auto_merge} auto-merge · {counts.human_review} need review
          </p>
        </div>
        <div className="flex gap-2">
          <button
            id="export-json-btn"
            onClick={() => handleExport('json')}
            className="btn-secondary"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </button>
          <button
            id="export-csv-btn"
            onClick={() => handleExport('csv')}
            className="btn-secondary"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {[
          { value: 'all',           label: 'All Matches',    count: counts.all },
          { value: 'auto_merge',    label: 'Auto-Merge',     count: counts.auto_merge },
          { value: 'human_review',  label: 'Needs Review',   count: counts.human_review },
          { value: 'keep_separate', label: 'Keep Separate',  count: counts.keep_separate },
        ].map(tab => (
          <button
            key={tab.value}
            onClick={() => setFilter(tab.value)}
            className={`filter-tab ${filter === tab.value ? 'active' : ''}`}
          >
            {tab.label}
            <span
              className="ml-1.5 px-1.5 py-0.5 rounded-full text-xs"
              style={{
                background: filter === tab.value ? 'rgba(0,0,0,0.15)' : 'var(--color-graphite)',
                color: filter === tab.value ? 'var(--color-obsidian)' : 'var(--color-fog)',
              }}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl" style={{ border: '1px solid var(--color-graphite)' }}>
        <div className="overflow-x-auto">
          <table className="table-obsidian">
            <thead>
              <tr>
                <th>Material A</th>
                <th>Material B</th>
                <th style={{ textAlign: 'center' }}>Score</th>
                <th>Layer</th>
                <th>Reason</th>
                <th>Status</th>
                <th style={{ textAlign: 'center' }}>Validate</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((match, idx) => {
                const score = match.match_score ?? 0;
                const scoreColor = score >= 0.95 ? '#4ade80'
                  : score >= 0.85 ? '#facc15'
                  : score >= 0.70 ? 'var(--color-copper)'
                  : '#f87171';
                const isValidated = ['approved','rejected','flagged'].includes(match.status);
                const isValidating = loading[match.id];

                return (
                  <tr key={idx}>
                    {/* Material 1 */}
                    <td>
                      <div
                        className="font-mono font-medium"
                        style={{ color: 'var(--color-copper)', fontSize: 13 }}
                      >
                        {match.material1_code}
                      </div>
                      <div className="text-mist truncate max-w-xs" style={{ fontSize: 13 }}>
                        {match.material1_desc}
                      </div>
                      {match.material1_cpse && (
                        <span className="badge badge-gray mt-0.5">{match.material1_cpse}</span>
                      )}
                    </td>

                    {/* Material 2 */}
                    <td>
                      <div
                        className="font-mono font-medium"
                        style={{ color: 'var(--color-prism-cyan)', fontSize: 13 }}
                      >
                        {match.material2_code}
                      </div>
                      <div className="text-mist truncate max-w-xs" style={{ fontSize: 13 }}>
                        {match.material2_desc}
                      </div>
                      {match.material2_cpse && (
                        <span className="badge badge-gray mt-0.5">{match.material2_cpse}</span>
                      )}
                    </td>

                    {/* Score */}
                    <td style={{ textAlign: 'center', minWidth: 80 }}>
                      <div className="font-semibold" style={{ color: scoreColor, fontSize: 18 }}>
                        {(score * 100).toFixed(0)}%
                      </div>
                      <div
                        className="w-full rounded-full mt-1 overflow-hidden"
                        style={{ height: 3, background: 'var(--color-graphite)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${score * 100}%`, background: scoreColor }}
                        />
                      </div>
                    </td>

                    {/* Layer */}
                    <td>
                      <LayerBadge layer={match.layer || match.match_layer || 'fuzzy'} />
                    </td>

                    {/* Reason */}
                    <td style={{ fontSize: 13, maxWidth: 200 }}>
                      <span className="text-fog line-clamp-2">
                        {match.match_reason || match.reason || '—'}
                      </span>
                    </td>

                    {/* Action status */}
                    <td>
                      <ActionBadge action={match.action} />
                    </td>

                    {/* Validate buttons */}
                    <td>
                      {!isValidated && match.action !== 'keep_separate' ? (
                        <div className="flex gap-1.5 justify-center">
                          <ValidateBtn
                            onClick={() => handleValidate(match.id, 'approve')}
                            disabled={isValidating}
                            title="Approve"
                            color="rgba(34,197,94,0.15)"
                            hoverColor="rgba(34,197,94,0.25)"
                            iconColor="#4ade80"
                            icon={<Check className="w-3.5 h-3.5" />}
                          />
                          <ValidateBtn
                            onClick={() => handleValidate(match.id, 'reject')}
                            disabled={isValidating}
                            title="Reject"
                            color="rgba(255,42,42,0.12)"
                            hoverColor="rgba(255,42,42,0.22)"
                            iconColor="#f87171"
                            icon={<X className="w-3.5 h-3.5" />}
                          />
                          <ValidateBtn
                            onClick={() => handleValidate(match.id, 'flag')}
                            disabled={isValidating}
                            title="Flag for expert review"
                            color="rgba(234,179,8,0.12)"
                            hoverColor="rgba(234,179,8,0.22)"
                            iconColor="#facc15"
                            icon={<Flag className="w-3.5 h-3.5" />}
                          />
                        </div>
                      ) : isValidated ? (
                        <span className="block text-center text-ash" style={{ fontSize: 12 }}>Done</span>
                      ) : (
                        <span className="block text-center text-graphite" style={{ fontSize: 12 }}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div
          className="px-4 py-3"
          style={{ borderTop: '1px solid var(--color-graphite)', background: 'var(--surface-panel)' }}
        >
          <span className="text-ash" style={{ fontSize: 13 }}>
            Showing {filtered.length} of {localMatches.length} matches
          </span>
        </div>
      </div>
    </div>
  );
}

/* ── Layer badge ── */
const LAYER_COLORS = {
  exact:     { bg: 'rgba(168,85,247,0.12)', color: '#c084fc', label: 'EXACT' },
  fuzzy:     { bg: 'rgba(42,127,255,0.12)', color: '#60a5fa', label: 'FUZZY' },
  attribute: { bg: 'rgba(204,145,102,0.12)', color: 'var(--color-copper)', label: 'ATTRIBUTE' },
  semantic:  { bg: 'rgba(34,197,94,0.12)', color: '#4ade80', label: 'SEMANTIC' },
};
function LayerBadge({ layer }) {
  const cfg = LAYER_COLORS[layer?.toLowerCase()] || LAYER_COLORS.fuzzy;
  return (
    <span
      className="badge"
      style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.color}30` }}
    >
      {cfg.label}
    </span>
  );
}

/* ── Action badge ── */
function ActionBadge({ action }) {
  const cfg =
    action === 'auto_merge'   ? { bg: 'rgba(34,197,94,0.1)',  color: '#4ade80',  label: 'AUTO MERGE' } :
    action === 'human_review' ? { bg: 'rgba(234,179,8,0.1)',  color: '#facc15',  label: 'REVIEW' } :
    action === 'flag_for_review' ? { bg: 'rgba(204,145,102,0.1)', color: 'var(--color-copper)', label: 'FLAGGED' } :
                                { bg: 'var(--color-graphite)', color: 'var(--color-fog)', label: 'SEPARATE' };
  return (
    <span
      className="badge"
      style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.color}25` }}
    >
      {cfg.label}
    </span>
  );
}

/* ── Validate icon button ── */
function ValidateBtn({ onClick, disabled, title, color, hoverColor, iconColor, icon }) {
  const [hovered, setHovered] = React.useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="p-1.5 rounded-lg transition-all disabled:opacity-40"
      style={{ background: hovered ? hoverColor : color, color: iconColor }}
    >
      {icon}
    </button>
  );
}
