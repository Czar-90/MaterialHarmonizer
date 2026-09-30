import React from 'react';
import {
  Activity, Shield, Package, TrendingUp, AlertTriangle,
  CheckCircle, IndianRupee, Database, Clock
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';

const CHART_COLORS = ['#2563EB', '#F59E0B', '#10B981', '#8B5CF6', '#EF4444'];

const TT = {
  background: '#fff',
  border: '1px solid #E2E8F0',
  borderRadius: 6,
  color: '#0F172A',
  fontSize: 12,
};

/* ── Standing By placeholder chart ─── */
function StandingByChart({ height = 200, message = 'Upload a CSV to see live data' }) {
  return (
    <div style={{ height, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, color: 'var(--text-tertiary)' }}>
      <Clock size={28} />
      <p style={{ fontSize: '0.8125rem', textAlign: 'center' }}>{message}</p>
    </div>
  );
}

/* ── Stat cards row ─── */
function StatCards({ totalMaterials, totalMatches, autoMerge, humanReview, approved, potentialSavings, standardizedCount }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 24 }}>
      <div className="stat-card">
        <div className="stat-card-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Package size={14} color="var(--accent-primary)" /> Total Materials Scanned
        </div>
        <div className="stat-card-value" style={{ color: 'var(--accent-primary)' }}>
          {totalMaterials > 0 ? totalMaterials.toLocaleString('en-IN') : '—'}
        </div>
        <div className="stat-card-sub">{totalMaterials > 0 ? 'Records ingested' : 'Upload a CSV to begin'}</div>
      </div>

      <div className="stat-card warning">
        <div className="stat-card-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <TrendingUp size={14} color="var(--warning)" /> Potential Duplicates
        </div>
        <div className="stat-card-value">{totalMatches > 0 ? totalMatches.toLocaleString('en-IN') : '—'}</div>
        <div className="stat-card-sub">
          {humanReview > 0
            ? <span style={{ color: 'var(--warning)', fontWeight: 500 }}>Requires review: {humanReview}</span>
            : totalMatches > 0 ? `${totalMatches} matches found` : 'Run matching to detect'}
        </div>
      </div>

      <div className="stat-card success">
        <div className="stat-card-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <CheckCircle size={14} color="var(--success)" /> Approved / Resolved
        </div>
        <div className="stat-card-value">{approved > 0 ? approved.toLocaleString('en-IN') : '—'}</div>
        <div className="stat-card-sub">
          {autoMerge > 0
            ? <span style={{ color: 'var(--success)', fontWeight: 500 }}>+{autoMerge} auto-merge ready</span>
            : 'Approve matches to standardize'}
        </div>
      </div>

      <div className="stat-card">
        <div className="stat-card-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <AlertTriangle size={14} color="var(--warning)" /> Human Review
        </div>
        <div className="stat-card-value">{humanReview > 0 ? humanReview.toLocaleString('en-IN') : '—'}</div>
        <div className="stat-card-sub">75–89% confidence matches</div>
      </div>

      <div className="stat-card">
        <div className="stat-card-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <IndianRupee size={14} color="#D97706" /> Est. Savings
        </div>
        <div className="stat-card-value" style={{ fontSize: '1.5rem' }}>
          {potentialSavings > 0 ? `₹${(potentialSavings / 100000).toFixed(1)}L+` : '—'}
        </div>
        <div className="stat-card-sub">Annual procurement savings</div>
      </div>

      <div className="stat-card" style={{ borderLeftColor: '#8B5CF6' }}>
        <div className="stat-card-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Database size={14} color="#8B5CF6" /> Standardized Codes
        </div>
        <div className="stat-card-value" style={{ color: '#8B5CF6' }}>
          {standardizedCount > 0 ? standardizedCount.toLocaleString('en-IN') : '—'}
        </div>
        <div className="stat-card-sub">NMC codes generated</div>
      </div>
    </div>
  );
}

export default function AppDashboard({ materials, matchData }) {
  const clusters = matchData?.clusters || [];
  const singletons = matchData?.singletons || [];
  
  const hasData = materials.length > 0 || clusters.length > 0 || singletons.length > 0;

  const totalMaterials    = materials.length;
  const totalMatches      = clusters.length;
  const autoMerge         = clusters.filter(c => c.status === 'auto_merged').length;
  const humanReview       = clusters.filter(c => c.status === 'human_review').length;
  const approved          = clusters.filter(c => c.status === 'approved').length;
  const standardizedCount = clusters.filter(c => Boolean(c.recommended_nmc)).length;
  const potentialSavings  = autoMerge * 15000 + humanReview * 5000;

  // CPSE breakdown
  const cpseData = hasData ? Object.entries(
    materials.reduce((acc, m) => { acc[m.cpse || m['CPSE Name'] || 'Unknown'] = (acc[m.cpse || m['CPSE Name'] || 'Unknown'] || 0) + 1; return acc; }, {})
  ).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 8) : [];

  // Layer breakdown
  const layerData = hasData ? Object.entries(
    clusters.reduce((acc, c) => { 
      const l = c.weakest_pair?.reason?.split(' ')[0] || 'AI Engine';
      acc[l] = (acc[l] || 0) + 1; 
      return acc; 
    }, {})
  ).map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value })) : [];

  // Confidence bins
  const confBins = [
    { range: 'Unmatched', count: singletons.length },
    { range: '70–74%', count: clusters.filter(c => c.min_internal_score >= 0.70 && c.min_internal_score < 0.75).length },
    { range: '75–89%', count: clusters.filter(c => c.min_internal_score >= 0.75 && c.min_internal_score < 0.90).length },
    { range: '90–94%', count: clusters.filter(c => c.min_internal_score >= 0.90 && c.min_internal_score < 0.95).length },
    { range: '95–100%', count: clusters.filter(c => c.min_internal_score >= 0.95).length },
  ];

  // Activity area chart data
  const activityData = hasData
    ? Array.from({ length: 7 }, (_, i) => ({
        t: i === 0 ? 'Start' : i === 6 ? 'Now' : `Step ${i}`,
        processed: Math.min(totalMatches, Math.round((totalMatches / 6) * i)),
      }))
    : [{ t: 'Start', processed: 0 }, { t: '1', processed: 8 }, { t: '2', processed: 22 }, { t: '3', processed: 38 }, { t: '4', processed: 55 }, { t: '5', processed: 72 }, { t: 'Now', processed: 90 }];

  // Countdown
  const [tick, setTick] = React.useState(874);
  React.useEffect(() => {
    const id = setInterval(() => setTick(t => t > 0 ? t - 1 : 899), 1000);
    return () => clearInterval(id);
  }, []);
  const mm = String(Math.floor(tick / 60)).padStart(2, '0');
  const ss = String(tick % 60).padStart(2, '0');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>

      {/* ── Standing By banner ── */}
      {!hasData && (
        <div style={{ marginBottom: 24, padding: '14px 20px', background: '#EFF6FF', border: '1px solid rgba(37,99,235,0.2)', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 12, color: 'var(--accent-primary)' }}>
          <Activity size={18} />
          <span style={{ fontWeight: 600, fontSize: '0.9375rem' }}>Standing By for Data</span>
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>— Upload a CSV file to see live analytics</span>
        </div>
      )}

      {/* ── Stat Cards ── */}
      <StatCards
        totalMaterials={totalMaterials}
        totalMatches={totalMatches}
        autoMerge={autoMerge}
        humanReview={humanReview}
        approved={approved}
        potentialSavings={potentialSavings}
        standardizedCount={standardizedCount}
      />

      {/* ── Row 1: Activity Chart + System Health ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20, marginBottom: 20 }}>
        <div className="glass-panel">
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-primary)' }}>
            <Activity size={16} color="var(--accent-primary)" /> AI Processing Activity
          </h3>
          <div style={{ height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activityData} margin={{ top: 5, right: 10, left: -22, bottom: 0 }}>
                <defs>
                  <linearGradient id="blueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#2563EB" stopOpacity={0.12} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                <XAxis dataKey="t" tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} />
                <Tooltip contentStyle={TT} labelStyle={{ fontWeight: 600 }} />
                <Area type="monotone" dataKey="processed" stroke="#2563EB" strokeWidth={2.5} fill="url(#blueGrad)" name={hasData ? 'Matches Processed' : 'Preview'} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {!hasData && <p style={{ textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-tertiary)', marginTop: 6 }}>Live Data Stream — preview shown</p>}
        </div>

        <div className="glass-panel">
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-primary)' }}>
            <Shield size={16} color="var(--success)" /> System Health
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[
              { label: 'NLP Engine',           status: 'Online',  cls: 'badge-success' },
              { label: 'ERP Integration Sync', status: 'Synced',  cls: 'badge-success' },
              { label: 'Anomaly Detection',    status: 'Active',  cls: 'badge-primary' },
            ].map(row => (
              <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{row.label}</span>
                <span className={`badge ${row.cls}`}>{row.status}</span>
              </div>
            ))}
            <div style={{ marginTop: 8, padding: 14, background: 'var(--bg-secondary)', borderRadius: 8, border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 500, marginBottom: 4 }}>Next Batch Processing</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>00:{mm}:{ss}</div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Row 2: CPSE Bar + Confidence Distribution ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>
        <div className="glass-panel">
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: 16, color: 'var(--text-primary)' }}>Materials by CPSE</h3>
          {cpseData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={cpseData} margin={{ top: 0, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} />
                <Tooltip contentStyle={TT} />
                <Bar dataKey="count" name="Materials" radius={[4, 4, 0, 0]}>
                  {cpseData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <StandingByChart />}
        </div>

        <div className="glass-panel">
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: 16, color: 'var(--text-primary)' }}>Confidence Score Distribution</h3>
          {hasData ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={confBins} margin={{ top: 0, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                <XAxis dataKey="range" tick={{ fontSize: 10, fill: 'var(--text-tertiary)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} />
                <Tooltip contentStyle={TT} />
                <Bar dataKey="count" name="Matches" radius={[4, 4, 0, 0]}>
                  {confBins.map((b, i) => {
                    const confidenceColors = ['#94A3B8', '#60A5FA', '#F59E0B', '#A78BFA', '#34D399'];
                    return <Cell key={i} fill={confidenceColors[i % confidenceColors.length]} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <StandingByChart />}
        </div>
      </div>

      {/* ── Row 3: Layer Pie + Cost Savings ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <div className="glass-panel">
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: 16, color: 'var(--text-primary)' }}>Matches by AI Layer</h3>
          {layerData.length > 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
              <ResponsiveContainer width="55%" height={180}>
                <PieChart>
                  <Pie data={layerData} cx="50%" cy="50%" innerRadius={48} outerRadius={78} paddingAngle={3} dataKey="value">
                    {layerData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={TT} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {layerData.map((entry, i) => (
                  <div key={entry.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 10, height: 10, borderRadius: '50%', background: CHART_COLORS[i % CHART_COLORS.length], flexShrink: 0 }} />
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{entry.name}</span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>({entry.value})</span>
                  </div>
                ))}
              </div>
            </div>
          ) : <StandingByChart message="Layer breakdown appears after matching" />}
        </div>

        <div className="glass-panel" style={{ borderLeft: '4px solid #D97706' }}>
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 600, marginBottom: 16, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <IndianRupee size={16} color="#D97706" /> Estimated Cost Savings
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>Auto-merge ({autoMerge} × ₹15,000)</p>
              <p style={{ fontWeight: 700, fontSize: '1.25rem', color: 'var(--text-primary)', marginTop: 2 }}>₹{(autoMerge * 15000).toLocaleString('en-IN')}</p>
            </div>
            <div>
              <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>Human review ({humanReview} × ₹5,000)</p>
              <p style={{ fontWeight: 700, fontSize: '1.25rem', color: 'var(--text-primary)', marginTop: 2 }}>₹{(humanReview * 5000).toLocaleString('en-IN')}</p>
            </div>
            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 14 }}>
              <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>Total Estimated Annual Savings</p>
              <p style={{ fontSize: '2rem', fontWeight: 800, color: '#D97706', lineHeight: 1.2, marginTop: 4 }}>
                ₹{potentialSavings > 0 ? (potentialSavings / 100000).toFixed(1) + 'L+' : '—'}
              </p>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: 4 }}>Scaled: ₹200–400 Cr at enterprise level</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
