import React, { useState } from 'react';
import toast from 'react-hot-toast';
import axios from 'axios';
import { CheckSquare, Check, X, Flag, Clock, FileText } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function ValidationDashboard({ matches, onUpdate }) {
  const [loading, setLoading]   = useState({});
  const [notes, setNotes]       = useState({});
  const [reviewer, setReviewer] = useState('Reviewer');

  const pending = matches.filter(m => m.status === 'pending' && m.action === 'human_review');

  const handleAction = async (matchId, action) => {
    setLoading(l => ({ ...l, [matchId]: true }));
    try {
      await axios.post(`${API_URL}/api/validate-match`, {
        matchId,
        action,
        notes: notes[matchId] || '',
        approvedBy: reviewer
      });
      const statusMap = { approve: 'approved', reject: 'rejected', flag: 'flagged' };
      const updated = matches.map(m => m.id === matchId ? { ...m, status: statusMap[action] } : m);
      onUpdate?.(updated);
      toast.success(`Match ${action}d by ${reviewer}`);
    } catch (err) {
      toast.error('Action failed: ' + (err.response?.data?.error || err.message));
    } finally {
      setLoading(l => ({ ...l, [matchId]: false }));
    }
  };

  return (
    <div className="animate-slide-up space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-paper-white font-medium flex items-center gap-2" style={{ fontSize: 28 }}>
            <CheckSquare className="w-6 h-6 text-copper" />
            Human Validation Workflow
          </h2>
          <p className="text-fog mt-1" style={{ fontSize: 14 }}>
            {pending.length} matches awaiting your decision
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-ash" style={{ fontSize: 13 }}>Reviewer:</label>
          <input
            type="text"
            value={reviewer}
            onChange={e => setReviewer(e.target.value)}
            className="input-obsidian"
            style={{ width: 160, borderRadius: 'var(--radius-lg)' }}
          />
        </div>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-3 gap-4">
        {[
          {
            label: 'Pending Review',
            count: pending.length,
            accent: '#facc15',
            Icon: Clock,
          },
          {
            label: 'Approved',
            count: matches.filter(m => m.status === 'approved').length,
            accent: '#4ade80',
            Icon: Check,
          },
          {
            label: 'Rejected',
            count: matches.filter(m => m.status === 'rejected').length,
            accent: '#f87171',
            Icon: X,
          },
        ].map(({ label, count, accent, Icon }) => (
          <div
            key={label}
            className="stat-card flex items-center gap-4"
            style={{ borderColor: `${accent}25` }}
          >
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: `${accent}18`, border: `1px solid ${accent}35` }}
            >
              <Icon className="w-4 h-4" style={{ color: accent }} />
            </div>
            <div>
              <p className="font-semibold text-paper-white" style={{ fontSize: 28, lineHeight: 1 }}>
                {count}
              </p>
              <p className="text-ash mt-1" style={{ fontSize: 12 }}>{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Cards */}
      {pending.length === 0 ? (
        <div
          className="rounded-xl py-20 text-center"
          style={{ background: 'var(--surface-panel)', border: '1px solid var(--color-graphite)' }}
        >
          <CheckSquare className="w-14 h-14 mx-auto mb-4 text-smoke" />
          <p className="text-fog" style={{ fontSize: 16 }}>
            {matches.length === 0
              ? 'No matches yet — run the matching engine first'
              : 'All matches have been validated! ✓'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {pending.map((match, idx) => {
            const score = match.match_score ?? 0;
            const scoreColor = score >= 0.85 ? '#4ade80' : score >= 0.70 ? '#facc15' : 'var(--color-copper)';
            return (
              <div
                key={match.id || idx}
                className="rounded-xl p-5 transition-all"
                style={{
                  background: 'var(--surface-panel)',
                  border: '1px solid var(--color-slate)',
                  borderLeft: `3px solid #facc15`,
                }}
              >
                <div className="flex flex-col lg:flex-row gap-5">

                  {/* Material comparison */}
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Material 1 */}
                    <div
                      className="p-4 rounded-lg"
                      style={{ background: 'rgba(42,127,255,0.05)', border: '1px solid rgba(42,127,255,0.15)' }}
                    >
                      <p
                        className="mb-1"
                        style={{ fontSize: 10, letterSpacing: '0.1em', color: 'var(--color-prism-cyan)', textTransform: 'uppercase' }}
                      >
                        Material A
                      </p>
                      <p
                        className="font-mono font-medium"
                        style={{ color: 'var(--color-copper)', fontSize: 14 }}
                      >
                        {match.material1_code}
                      </p>
                      <p className="text-mist mt-1" style={{ fontSize: 13 }}>{match.material1_desc}</p>
                      {match.material1_cpse && (
                        <span className="badge badge-blue mt-2">{match.material1_cpse}</span>
                      )}
                    </div>

                    {/* Material 2 */}
                    <div
                      className="p-4 rounded-lg"
                      style={{ background: 'rgba(204,145,102,0.05)', border: '1px solid rgba(204,145,102,0.15)' }}
                    >
                      <p
                        className="mb-1"
                        style={{ fontSize: 10, letterSpacing: '0.1em', color: 'var(--color-copper)', textTransform: 'uppercase' }}
                      >
                        Material B
                      </p>
                      <p
                        className="font-mono font-medium"
                        style={{ color: 'var(--color-prism-cyan)', fontSize: 14 }}
                      >
                        {match.material2_code}
                      </p>
                      <p className="text-mist mt-1" style={{ fontSize: 13 }}>{match.material2_desc}</p>
                      {match.material2_cpse && (
                        <span className="badge badge-blue mt-2">{match.material2_cpse}</span>
                      )}
                    </div>
                  </div>

                  {/* Score & reason */}
                  <div className="lg:w-52 flex flex-col gap-3 justify-center">
                    <div className="text-center">
                      <p className="font-bold" style={{ fontSize: 40, color: scoreColor, lineHeight: 1 }}>
                        {Math.round(score * 100)}%
                      </p>
                      <p className="text-ash mt-1" style={{ fontSize: 12 }}>Confidence Score</p>
                    </div>
                    <div
                      className="rounded-lg p-3"
                      style={{ background: 'var(--surface-floating)', border: '1px solid var(--color-graphite)' }}
                    >
                      <p className="text-ash flex items-center gap-1 mb-1" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        <FileText className="w-3 h-3" /> Reason
                      </p>
                      <p className="text-mist" style={{ fontSize: 13 }}>
                        {match.match_reason || match.reason || 'No reason provided'}
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="lg:w-60 flex flex-col gap-3 justify-center">
                    <textarea
                      placeholder="Optional notes…"
                      value={notes[match.id] || ''}
                      onChange={e => setNotes(n => ({ ...n, [match.id]: e.target.value }))}
                      rows={2}
                      className="input-obsidian resize-none"
                      style={{ borderRadius: 'var(--radius-lg)', fontSize: 13 }}
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleAction(match.id, 'approve')}
                        disabled={loading[match.id]}
                        className="flex-1 flex items-center justify-center gap-1.5 font-medium py-2.5 rounded-lg transition-all disabled:opacity-50"
                        style={{ background: 'rgba(34,197,94,0.15)', color: '#4ade80', border: '1px solid rgba(34,197,94,0.3)', fontSize: 13 }}
                      >
                        <Check className="w-4 h-4" /> Approve
                      </button>
                      <button
                        onClick={() => handleAction(match.id, 'reject')}
                        disabled={loading[match.id]}
                        className="flex-1 flex items-center justify-center gap-1.5 font-medium py-2.5 rounded-lg transition-all disabled:opacity-50"
                        style={{ background: 'rgba(255,42,42,0.12)', color: '#f87171', border: '1px solid rgba(255,42,42,0.3)', fontSize: 13 }}
                      >
                        <X className="w-4 h-4" /> Reject
                      </button>
                      <button
                        onClick={() => handleAction(match.id, 'flag')}
                        disabled={loading[match.id]}
                        title="Flag for expert review"
                        className="p-2.5 rounded-lg transition-all disabled:opacity-50"
                        style={{ background: 'rgba(234,179,8,0.12)', color: '#facc15', border: '1px solid rgba(234,179,8,0.3)' }}
                      >
                        <Flag className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
