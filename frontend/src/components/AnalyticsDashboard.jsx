import React from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  PieChart, Pie, Cell, ResponsiveContainer
} from 'recharts';
import {
  Package, TrendingUp, AlertTriangle, CheckCircle,
  BarChart2, IndianRupee
} from 'lucide-react';

const CHART_COLORS = ['#2a7fff', '#cc9166', '#4ade80', '#facc15', '#c084fc'];

const CUSTOM_TOOLTIP_STYLE = {
  background: 'var(--surface-floating)',
  border: '1px solid var(--color-slate)',
  borderRadius: 8,
  color: 'var(--color-bone)',
  fontSize: 12,
};

export default function AnalyticsDashboard({ materials, matches }) {
  const totalMaterials   = materials.length;
  const autoMerge        = matches.filter(m => (m.match_score ?? 0) >= 0.90).length;
  const humanReview      = matches.filter(m => (m.match_score ?? 0) >= 0.75 && (m.match_score ?? 0) < 0.90).length;
  const approved         = matches.filter(m => m.status === 'approved').length;
  const potentialSavings = (autoMerge * 15000) + (humanReview * 5000);

  // CPSE breakdown
  const cpseData = Object.entries(
    materials.reduce((acc, m) => {
      acc[m.cpse || 'Unknown'] = (acc[m.cpse || 'Unknown'] || 0) + 1;
      return acc;
    }, {})
  )
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  // Match layer breakdown
  const layerData = Object.entries(
    matches.reduce((acc, m) => {
      const layer = m.layer || m.match_layer || 'fuzzy';
      acc[layer] = (acc[layer] || 0) + 1;
      return acc;
    }, {})
  ).map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value }));

  // Confidence distribution
  const confBins = [
    { range: '50–64%', count: matches.filter(m => (m.match_score ?? 0) >= 0.50 && (m.match_score ?? 0) < 0.65).length },
    { range: '65–74%', count: matches.filter(m => (m.match_score ?? 0) >= 0.65 && (m.match_score ?? 0) < 0.75).length },
    { range: '75–84%', count: matches.filter(m => (m.match_score ?? 0) >= 0.75 && (m.match_score ?? 0) < 0.85).length },
    { range: '85–89%', count: matches.filter(m => (m.match_score ?? 0) >= 0.85 && (m.match_score ?? 0) < 0.90).length },
    { range: '90–100%', count: matches.filter(m => (m.match_score ?? 0) >= 0.90).length },
  ];

  const statCards = [
    { label: 'Total Materials',    value: totalMaterials,  Icon: Package,        accent: 'var(--color-prism-cyan)' },
    { label: 'Total Matches',      value: matches.length,  Icon: TrendingUp,     accent: 'var(--color-copper)' },
    { label: 'Auto-Merge Ready',   value: autoMerge,       Icon: CheckCircle,    accent: '#4ade80' },
    { label: 'Need Human Review',  value: humanReview,     Icon: AlertTriangle,  accent: '#facc15' },
    { label: 'Approved',           value: approved,        Icon: CheckCircle,    accent: '#4ade80' },
    {
      label: 'Est. Annual Savings',
      value: `₹${(potentialSavings / 100000).toFixed(1)}L+`,
      Icon: IndianRupee,
      accent: 'var(--color-copper)',
      isString: true,
    },
  ];

  return (
    <div className="animate-slide-up space-y-8">

      {/* Header */}
      <div>
        <h2 className="text-paper-white font-medium flex items-center gap-2" style={{ fontSize: 28 }}>
          <BarChart2 className="w-6 h-6 text-copper" />
          Analytics Dashboard
        </h2>
        <p className="text-fog mt-1" style={{ fontSize: 14 }}>
          Live statistics from the matching engine
        </p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {statCards.map(({ label, value, Icon, accent, isString }) => (
          <div key={label} className="stat-card flex flex-col gap-3">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: `${accent}18`, border: `1px solid ${accent}35` }}
            >
              <Icon className="w-4 h-4" style={{ color: accent }} />
            </div>
            <div>
              <p
                className="font-semibold text-paper-white"
                style={{ fontSize: isString ? 18 : 26, lineHeight: 1 }}
              >
                {value}
              </p>
              <p className="text-ash mt-1" style={{ fontSize: 12 }}>{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* CPSE Bar Chart */}
        <div className="card-panel">
          <h3 className="text-bone font-medium mb-5" style={{ fontSize: 15 }}>Materials by CPSE</h3>
          {cpseData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={cpseData} margin={{ top: 0, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-graphite)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--color-fog)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--color-fog)' }} />
                <Tooltip contentStyle={CUSTOM_TOOLTIP_STYLE} />
                <Bar dataKey="count" name="Materials" radius={[4,4,0,0]}>
                  {cpseData.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-48 flex items-center justify-center text-ash" style={{ fontSize: 14 }}>
              No data yet
            </div>
          )}
        </div>

        {/* Confidence Distribution */}
        <div className="card-panel">
          <h3 className="text-bone font-medium mb-5" style={{ fontSize: 15 }}>
            Confidence Score Distribution
          </h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={confBins} margin={{ top: 0, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-graphite)" />
              <XAxis dataKey="range" tick={{ fontSize: 11, fill: 'var(--color-fog)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--color-fog)' }} />
              <Tooltip contentStyle={CUSTOM_TOOLTIP_STYLE} />
              <Bar dataKey="count" name="Matches" radius={[4,4,0,0]}>
                {confBins.map((b, i) => (
                  <Cell
                    key={i}
                    fill={
                      b.range === '90–100%' ? '#4ade80'
                      : b.range.startsWith('75') || b.range.startsWith('85') ? '#facc15'
                      : 'var(--color-slate)'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Layer Pie */}
        {layerData.length > 0 && (
          <div className="card-panel">
            <h3 className="text-bone font-medium mb-5" style={{ fontSize: 15 }}>Matches by Layer</h3>
            <div className="flex items-center gap-6">
              <ResponsiveContainer width="50%" height={180}>
                <PieChart>
                  <Pie
                    data={layerData}
                    cx="50%" cy="50%"
                    innerRadius={50} outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {layerData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={CUSTOM_TOOLTIP_STYLE} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2">
                {layerData.map((entry, i) => (
                  <div key={entry.name} className="flex items-center gap-2">
                    <div
                      className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ background: CHART_COLORS[i % CHART_COLORS.length] }}
                    />
                    <span className="text-mist" style={{ fontSize: 13 }}>{entry.name}</span>
                    <span className="text-ash" style={{ fontSize: 12 }}>({entry.value})</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Savings projection */}
        <div
          className="card-panel relative overflow-hidden"
          style={{ border: '1px solid rgba(204,145,102,0.25)' }}
        >
          {/* Ambient glow */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background: 'radial-gradient(ellipse 80% 60% at 50% 100%, rgba(204,145,102,0.08) 0%, transparent 70%)',
            }}
          />
          <h3 className="text-bone font-medium mb-5 relative" style={{ fontSize: 15 }}>
            Estimated Cost Savings
          </h3>
          <div className="space-y-4 relative">
            <div>
              <p className="text-ash" style={{ fontSize: 13 }}>
                Auto-merge ({autoMerge} matches × ₹15,000)
              </p>
              <p className="text-paper-white font-semibold mt-1" style={{ fontSize: 22 }}>
                ₹{(autoMerge * 15000).toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-ash" style={{ fontSize: 13 }}>
                Reviewed ({humanReview} matches × ₹5,000)
              </p>
              <p className="text-paper-white font-semibold mt-1" style={{ fontSize: 22 }}>
                ₹{(humanReview * 5000).toLocaleString('en-IN')}
              </p>
            </div>
            <div style={{ borderTop: '1px solid var(--color-graphite)', paddingTop: 16 }}>
              <p className="text-ash" style={{ fontSize: 13 }}>Total Estimated Annual Savings</p>
              <p
                className="font-bold text-copper-gradient mt-1"
                style={{ fontSize: 36, lineHeight: 1 }}
              >
                ₹{(potentialSavings / 100000).toFixed(1)}L+
              </p>
              <p className="text-ash mt-1" style={{ fontSize: 12 }}>
                Scaled: ₹200–400 Cr at enterprise level
              </p>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
