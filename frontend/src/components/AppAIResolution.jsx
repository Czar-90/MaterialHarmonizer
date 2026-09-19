import React, { useState } from 'react';
import { Cpu, CheckCircle2, XCircle, AlertCircle, ArrowRight, GitMerge, Upload } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/* ── NMC Code Generator ───────────────────────────────────────────────────────
   Generates a standardized National Material Code from two material records.
   Format: NMC-[CATEGORY_PREFIX]-[SPEC_HASH]-[SEQ]
   Example: NMC-BRG-6204Z-001, NMC-VLV-GT04-001
*/
function generateNMCCode(m1, m2, index) {
  const desc1 = (m1.material1_desc || m1.desc1 || '').toUpperCase();
  const desc2 = (m2 && m2.material2_desc) || '';
  const specs1 = (m1.material1_specs || m1.specs1 || '').toUpperCase();
  const code1  = (m1.material1_code || m1.code1 || '').toUpperCase();

  // Category prefix map
  const CATEGORY_PREFIXES = {
    'BEARING':   'BRG', 'ROLLER':   'BRG', 'BALL BEARING': 'BRG', 'THRUST': 'BRG',
    'VALVE':     'VLV', 'GATE':     'VLV', 'BALL VALVE':   'VLV',
    'BOLT':      'BLT', 'SCREW':    'BLT', 'STUD':         'BLT', 'FASTENER': 'BLT',
    'NUT':       'NUT', 'LOCKNUT':  'NUT',
    'WASHER':    'WSH',
    'PIPE':      'PIP', 'TUBE':     'PIP', 'TUBING':       'PIP', 'HOSE':    'HOS',
    'PLATE':     'PLT', 'SHEET':    'PLT', 'STRIP':        'PLT',
    'MOTOR':     'MTR', 'PUMP':     'PMP', 'COMPRESSOR':   'CMP',
    'SEAL':      'SLG', 'GASKET':   'GSK', 'O-RING':       'ORG',
    'FILTER':    'FLT', 'STRAINER': 'FLT',
    'CABLE':     'CAB', 'WIRE':     'WIR',
    'SWITCH':    'SWT', 'RELAY':    'RLY', 'CONTACTOR':    'CON',
    'OIL':       'OIL', 'GREASE':  'GRS', 'LUBRICANT':    'LUB',
    'COUPLING':  'CPL', 'FLANGE':  'FLG', 'ELBOW':        'ELB',
  };

  // Find category prefix
  let prefix = 'MAT';
  for (const [keyword, code] of Object.entries(CATEGORY_PREFIXES)) {
    if (desc1.includes(keyword)) {
      prefix = code;
      break;
    }
  }

  // Extract meaningful spec part from code or description
  // e.g. "6204-Z" from "BEARING, BALL, 6204-Z" or code "MAT-8921"
  const specPart = extractSpecPart(code1, desc1, specs1);

  // Sequence number (padded)
  const seq = String(index + 1).padStart(3, '0');

  return `NMC-${prefix}-${specPart}-${seq}`;
}

function extractSpecPart(code, desc, specs) {
  // Try to get the most meaningful short code from material code
  // e.g. "MAT-8921" → "8921", "BRG-6204Z" → "6204Z"
  const codeClean = code.replace(/^[A-Z]+-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 8);
  if (codeClean.length >= 3) return codeClean;

  // Try to extract alphanumeric token from description
  // e.g. "Bearing, Ball, 6204-2Z" → "62042Z"
  const tokenMatch = (desc + ' ' + specs).match(/\b([A-Z0-9]{3,10})\b/g);
  if (tokenMatch) {
    const tokens = tokenMatch.filter(t => /\d/.test(t)); // prefer tokens with numbers
    if (tokens.length > 0) return tokens[0].replace(/[^A-Z0-9]/g, '').slice(0, 8);
    return tokenMatch[0].replace(/[^A-Z0-9]/g, '').slice(0, 8);
  }

  // Last resort: hash first few chars of desc
  return desc.replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'UNIQ';
}

function generateStandardizedDesc(m) {
  const desc1 = m.material1_desc || m.desc1 || '';
  const desc2 = m.material2_desc || m.desc2 || '';
  if (!desc2 || desc1.toLowerCase() === desc2.toLowerCase()) return desc1;
  // Return the longer/more specific description
  return desc1.length >= desc2.length ? desc1 : desc2;
}

/* ── Component ──────────────────────────────────────────────────────────────── */
export default function AppAIResolution({ matches, materials, onUpdate, onGoToUpload }) {
  const [localMatches, setLocalMatches] = useState(matches);
  const [loading, setLoading] = useState({});

  React.useEffect(() => { setLocalMatches(matches); }, [matches]);

  const handleAction = async (matchId, action) => {
    setLoading(l => ({ ...l, [matchId]: true }));
    try {
      await axios.post(`${API_URL}/api/validate-match`, { matchId, action });
      const statusMap = { approve: 'approved', reject: 'rejected', flag: 'flagged' };
      const updated = localMatches.map(m =>
        m.id === matchId ? { ...m, status: statusMap[action] } : m
      );
      setLocalMatches(updated);
      onUpdate?.(updated);
      toast.success(`Match ${action}d successfully`);
    } catch (err) {
      toast.error('Action failed: ' + (err.response?.data?.error || err.message));
    } finally {
      setLoading(l => ({ ...l, [matchId]: false }));
    }
  };

  // ALL matches shown — no auto-approval, user decides everything
  const pending  = localMatches.filter(m => !m.status || m.status === 'pending');
  const resolved = localMatches.filter(m => m.status && m.status !== 'pending');

  if (localMatches.length === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 360, gap: 16 }}>
        <Cpu size={48} color="var(--text-tertiary)" />
        <h3 style={{ fontSize: '1.125rem', fontWeight: 600, color: 'var(--text-primary)' }}>No Matches Yet</h3>
        <p style={{ color: 'var(--text-secondary)', textAlign: 'center', maxWidth: 360 }}>
          Upload a CSV file first, then run the matching engine to see AI-recommended material mappings here.
        </p>
        <button className="btn btn-primary" onClick={onGoToUpload} style={{ marginTop: 8 }}>
          <Upload size={16} /> Go to Upload
        </button>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <h2 style={{ fontSize: '1.125rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-primary)', marginBottom: 4 }}>
            <Cpu size={20} color="var(--accent-primary)" />
            AI Material Matching &amp; Resolution
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            Review and approve AI-recommended material mappings across CPSEs.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <span className="badge badge-warning" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <AlertCircle size={12} /> {pending.length} Pending Review
          </span>
          <span className="badge badge-success" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <CheckCircle2 size={12} /> {resolved.length} Resolved
          </span>
        </div>
      </div>

      {/* Match cards — ALL shown, user decides */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {localMatches.map((match, idx) => {
          const score = Math.round((match.match_score ?? match.confidence ?? 0) * 100);
          const isHigh = score >= 90;
          const isDone = match.status && match.status !== 'pending';
          const matchId = match.id ?? `match-${idx}`;

          // Generate NMC code
          const nmcCode = generateNMCCode(match, match, idx);
          const stdDesc = generateStandardizedDesc(match);
          const layer   = match.match_layer || match.layer || match.match_reason?.split(' ')[0] || 'AI Engine';

          return (
            <div
              key={matchId}
              className="glass-panel"
              style={{ position: 'relative', overflow: 'visible' }}
            >
              {/* Confidence badge top-right */}
              <div style={{
                position: 'absolute', top: -1, right: 20,
                padding: '4px 12px',
                background: isHigh ? 'var(--success-light)' : score >= 75 ? 'var(--warning-light)' : '#FEF2F2',
                color: isHigh ? 'var(--success)' : score >= 75 ? 'var(--warning)' : 'var(--danger)',
                borderBottom: `1px solid var(--border-color)`,
                borderLeft: `1px solid var(--border-color)`,
                borderRight: `1px solid var(--border-color)`,
                borderBottomLeftRadius: 8,
                borderBottomRightRadius: 8,
                fontSize: '0.75rem', fontWeight: 700,
                display: 'flex', alignItems: 'center', gap: 5,
              }}>
                <Cpu size={12} /> Match Confidence: {score}%
              </div>

              {/* Resolved overlay */}
              {isDone && (
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.75)', zIndex: 2, borderRadius: 8 }}>
                  <span className={`badge ${match.status === 'approved' ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: '0.9rem', padding: '8px 20px' }}>
                    {match.status.toUpperCase()}
                  </span>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 24, alignItems: 'center', marginTop: 20, opacity: isDone ? 0.55 : 1 }}>

                {/* Source materials */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {[
                    {
                      cpse: match.material1_cpse || match.cpse1 || 'CPSE A',
                      code: match.material1_code || match.code1 || '—',
                      desc: match.material1_desc || match.desc1 || '—',
                    },
                    {
                      cpse: match.material2_cpse || match.cpse2 || 'CPSE B',
                      code: match.material2_code || match.code2 || '—',
                      desc: match.material2_desc || match.desc2 || '—',
                    },
                  ].map((src, i) => (
                    <div key={i} style={{ padding: '14px 16px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 8 }}>
                      <span className="badge badge-primary" style={{ marginBottom: 6, display: 'inline-block' }}>{src.cpse}</span>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginBottom: 2, fontFamily: 'monospace' }}>{src.code}</div>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.9375rem' }}>{src.desc}</div>
                    </div>
                  ))}
                </div>

                {/* Arrows */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, color: 'var(--text-tertiary)' }}>
                  <div style={{ width: 1, height: 30, background: 'var(--border-color)' }} />
                  <GitMerge size={22} color="var(--accent-primary)" />
                  <ArrowRight size={16} />
                  <div style={{ width: 1, height: 30, background: 'var(--border-color)' }} />
                </div>

                {/* Recommended output box */}
                <div style={{ padding: 20, background: 'white', border: '2px solid var(--accent-primary)', borderRadius: 8, boxShadow: '0 4px 16px rgba(37,99,235,0.08)' }}>
                  <div style={{ color: 'var(--accent-primary)', fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
                    Recommended National Code
                  </div>
                  <div style={{ fontSize: '1.125rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: 12, fontFamily: 'monospace', letterSpacing: '-0.01em' }}>
                    {nmcCode}
                  </div>

                  <div style={{ marginBottom: 8 }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 500, marginBottom: 2 }}>Standardized Description</div>
                    <div style={{ fontWeight: 500, color: 'var(--text-primary)', fontSize: '0.875rem' }}>{stdDesc}</div>
                  </div>

                  <div style={{ marginBottom: 8 }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 500, marginBottom: 2 }}>Match Layer</div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--text-primary)' }}>
                      {match.match_reason || layer}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                    <button
                      className="btn btn-primary"
                      style={{ flex: 1, opacity: loading[matchId] ? 0.6 : 1 }}
                      disabled={isDone || loading[matchId]}
                      onClick={() => handleAction(matchId, 'approve')}
                    >
                      <CheckCircle2 size={15} /> Approve
                    </button>
                    <button
                      className="btn btn-outline"
                      style={{ opacity: loading[matchId] ? 0.6 : 1 }}
                      disabled={isDone || loading[matchId]}
                      onClick={() => handleAction(matchId, 'reject')}
                    >
                      <XCircle size={15} /> Reject
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {pending.length === 0 && localMatches.length > 0 && (
        <div className="glass-panel" style={{ textAlign: 'center', padding: 48, marginTop: 20 }}>
          <CheckCircle2 size={44} color="var(--success)" style={{ margin: '0 auto 12px' }} />
          <h3 style={{ fontSize: '1.125rem', fontWeight: 600, marginBottom: 8, color: 'var(--text-primary)' }}>All Mappings Resolved</h3>
          <p style={{ color: 'var(--text-secondary)' }}>All match candidates have been reviewed.</p>
        </div>
      )}
    </div>
  );
}
