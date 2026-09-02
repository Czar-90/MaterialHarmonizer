import React, { useState } from 'react';
import toast from 'react-hot-toast';
import axios from 'axios';
import { CheckSquare, Check, X, Flag, Clock, FileText } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function ValidationDashboard({ matches, onUpdate }) {
  const [loading, setLoading] = useState({});
  const [notes, setNotes]     = useState({});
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
          <h2 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <CheckSquare className="w-6 h-6 text-blue-600" />
            Human Validation Workflow
          </h2>
          <p className="text-gray-500 text-sm mt-1">
            {pending.length} matches awaiting your decision
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-600 font-medium">Reviewer:</label>
          <input
            type="text"
            value={reviewer}
            onChange={e => setReviewer(e.target.value)}
            className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-blue-300 outline-none"
          />
        </div>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Pending Review', count: pending.length, color: 'text-yellow-700', bg: 'bg-yellow-50 border-yellow-200', Icon: Clock },
          { label: 'Approved',       count: matches.filter(m => m.status === 'approved').length, color: 'text-green-700', bg: 'bg-green-50 border-green-200', Icon: Check },
          { label: 'Rejected',       count: matches.filter(m => m.status === 'rejected').length, color: 'text-red-700',   bg: 'bg-red-50 border-red-200', Icon: X },
        ].map(({ label, count, color, bg, Icon }) => (
          <div key={label} className={`card border ${bg} flex items-center gap-4`}>
            <Icon className={`w-8 h-8 ${color} flex-shrink-0`} />
            <div>
              <p className={`text-3xl font-black ${color}`}>{count}</p>
              <p className="text-xs text-gray-600 font-medium">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Cards */}
      {pending.length === 0 ? (
        <div className="card text-center py-16 text-gray-400">
          <CheckSquare className="w-16 h-16 mx-auto mb-4 opacity-20" />
          <p className="text-lg font-semibold">
            {matches.length === 0
              ? 'No matches yet — run the matching engine first'
              : 'All matches have been validated! 🎉'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {pending.map((match, idx) => {
            const score = match.match_score ?? 0;
            return (
              <div key={match.id || idx} className="card border-l-4 border-yellow-400 hover:shadow-lg transition-shadow">
                <div className="flex flex-col lg:flex-row gap-4">

                  {/* Match info */}
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-3 bg-blue-50 rounded-lg">
                      <p className="text-xs font-semibold text-blue-500 mb-1">MATERIAL 1</p>
                      <p className="font-mono font-bold text-blue-800">{match.material1_code}</p>
                      <p className="text-sm text-gray-700">{match.material1_desc}</p>
                      {match.material1_cpse && <span className="badge-blue text-xs mt-1">{match.material1_cpse}</span>}
                    </div>
                    <div className="p-3 bg-indigo-50 rounded-lg">
                      <p className="text-xs font-semibold text-indigo-500 mb-1">MATERIAL 2</p>
                      <p className="font-mono font-bold text-indigo-800">{match.material2_code}</p>
                      <p className="text-sm text-gray-700">{match.material2_desc}</p>
                      {match.material2_cpse && <span className="badge-blue text-xs mt-1">{match.material2_cpse}</span>}
                    </div>
                  </div>

                  {/* Score & reason */}
                  <div className="lg:w-56 flex flex-col gap-2 justify-center">
                    <div className="text-center">
                      <p className="text-4xl font-black text-yellow-600">{Math.round(score * 100)}%</p>
                      <p className="text-xs text-gray-500 mt-0.5">Confidence Score</p>
                    </div>
                    <div className="text-xs text-gray-600 bg-gray-50 p-2 rounded-lg">
                      <p className="font-semibold text-gray-700 mb-0.5 flex items-center gap-1">
                        <FileText className="w-3 h-3" /> Reason
                      </p>
                      {match.match_reason || match.reason || 'No reason provided'}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="lg:w-64 flex flex-col gap-2 justify-center">
                    <textarea
                      placeholder="Optional notes…"
                      value={notes[match.id] || ''}
                      onChange={e => setNotes(n => ({ ...n, [match.id]: e.target.value }))}
                      className="border border-gray-200 rounded-lg text-sm px-3 py-2 focus:ring-2 focus:ring-blue-300 outline-none resize-none"
                      rows={2}
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleAction(match.id, 'approve')}
                        disabled={loading[match.id]}
                        className="flex-1 flex items-center justify-center gap-1.5 bg-green-600 hover:bg-green-700 text-white font-semibold py-2 rounded-lg text-sm transition-colors disabled:opacity-50"
                      >
                        <Check className="w-4 h-4" /> Approve
                      </button>
                      <button
                        onClick={() => handleAction(match.id, 'reject')}
                        disabled={loading[match.id]}
                        className="flex-1 flex items-center justify-center gap-1.5 bg-red-500 hover:bg-red-600 text-white font-semibold py-2 rounded-lg text-sm transition-colors disabled:opacity-50"
                      >
                        <X className="w-4 h-4" /> Reject
                      </button>
                      <button
                        onClick={() => handleAction(match.id, 'flag')}
                        disabled={loading[match.id]}
                        title="Flag for expert review"
                        className="p-2 bg-yellow-100 hover:bg-yellow-200 text-yellow-700 rounded-lg transition-colors disabled:opacity-50"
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
