import React from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  PieChart, Pie, Cell, ResponsiveContainer
} from 'recharts';
import { Package, TrendingUp, AlertTriangle, CheckCircle, BarChart2, IndianRupee } from 'lucide-react';

const COLORS = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#dc2626'];

export default function AnalyticsDashboard({ materials, matches }) {
  const totalMaterials  = materials.length;
  const autoMerge       = matches.filter(m => (m.match_score ?? 0) >= 0.90).length;
  const humanReview     = matches.filter(m => (m.match_score ?? 0) >= 0.75 && (m.match_score ?? 0) < 0.90).length;
  const approved        = matches.filter(m => m.status === 'approved').length;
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
    { range: '50-64%', count: matches.filter(m => (m.match_score ?? 0) >= 0.50 && (m.match_score ?? 0) < 0.65).length },
    { range: '65-74%', count: matches.filter(m => (m.match_score ?? 0) >= 0.65 && (m.match_score ?? 0) < 0.75).length },
    { range: '75-84%', count: matches.filter(m => (m.match_score ?? 0) >= 0.75 && (m.match_score ?? 0) < 0.85).length },
    { range: '85-89%', count: matches.filter(m => (m.match_score ?? 0) >= 0.85 && (m.match_score ?? 0) < 0.90).length },
    { range: '90-100%', count: matches.filter(m => (m.match_score ?? 0) >= 0.90).length },
  ];

  const statCards = [
    {
      label: 'Total Materials',
      value: totalMaterials,
      Icon: Package,
      color: 'from-blue-500 to-blue-700',
      light: 'bg-blue-50 text-blue-700'
    },
    {
      label: 'Total Matches',
      value: matches.length,
      Icon: TrendingUp,
      color: 'from-indigo-500 to-purple-700',
      light: 'bg-indigo-50 text-indigo-700'
    },
    {
      label: 'Auto-Merge Ready',
      value: autoMerge,
      Icon: CheckCircle,
      color: 'from-emerald-500 to-green-700',
      light: 'bg-green-50 text-green-700'
    },
    {
      label: 'Need Human Review',
      value: humanReview,
      Icon: AlertTriangle,
      color: 'from-yellow-500 to-orange-600',
      light: 'bg-yellow-50 text-yellow-700'
    },
    {
      label: 'Approved',
      value: approved,
      Icon: CheckCircle,
      color: 'from-teal-500 to-cyan-700',
      light: 'bg-teal-50 text-teal-700'
    },
    {
      label: 'Est. Annual Savings',
      value: `₹${(potentialSavings / 100000).toFixed(1)}L+`,
      Icon: IndianRupee,
      color: 'from-rose-500 to-pink-700',
      light: 'bg-rose-50 text-rose-700',
      isString: true
    },
  ];

  return (
    <div className="animate-slide-up space-y-8">

      {/* Header */}
      <div>
        <h2 className="text-2xl font-black text-gray-900 flex items-center gap-2">
          <BarChart2 className="w-6 h-6 text-blue-600" />
          Analytics Dashboard
        </h2>
        <p className="text-gray-500 text-sm mt-1">
          Live statistics from the matching engine
        </p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {statCards.map(({ label, value, Icon, color, light, isString }) => (
          <div key={label} className="card flex flex-col gap-3 hover:shadow-lg transition-shadow">
            <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center shadow-md`}>
              <Icon className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className={`text-2xl font-black ${isString ? 'text-lg' : ''} text-gray-900`}>{value}</p>
              <p className="text-xs text-gray-500 font-medium mt-0.5">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* CPSE Distribution */}
        <div className="card">
          <h3 className="font-bold text-gray-800 mb-4">Materials by CPSE</h3>
          {cpseData.length > 0 ? (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={cpseData} margin={{ top: 0, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Bar dataKey="count" name="Materials" radius={[4, 4, 0, 0]}>
                  {cpseData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-48 flex items-center justify-center text-gray-400 text-sm">No data</div>
          )}
        </div>

        {/* Confidence Distribution */}
        <div className="card">
          <h3 className="font-bold text-gray-800 mb-4">Confidence Score Distribution</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={confBins} margin={{ top: 0, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="range" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
              <Bar dataKey="count" name="Matches" radius={[4, 4, 0, 0]}>
                {confBins.map((b, i) => (
                  <Cell key={i} fill={b.range === '90-100%' ? '#059669' : b.range.startsWith('75') || b.range.startsWith('85') ? '#d97706' : '#94a3b8'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Layer breakdown pie */}
        {layerData.length > 0 && (
          <div className="card">
            <h3 className="font-bold text-gray-800 mb-4">Matches by Layer</h3>
            <div className="flex items-center gap-6">
              <ResponsiveContainer width="50%" height={180}>
                <PieChart>
                  <Pie data={layerData} cx="50%" cy="50%" innerRadius={45} outerRadius={80}
                    paddingAngle={3} dataKey="value">
                    {layerData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2">
                {layerData.map((entry, i) => (
                  <div key={entry.name} className="flex items-center gap-2 text-sm">
                    <div className="w-3 h-3 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                    <span className="text-gray-700 font-medium">{entry.name}</span>
                    <span className="text-gray-500">({entry.value})</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Savings projection */}
        <div className="card bg-gradient-to-br from-blue-700 to-indigo-800 text-white">
          <h3 className="font-bold mb-4">💰 Estimated Cost Savings</h3>
          <div className="space-y-4">
            <div>
              <p className="text-blue-200 text-sm">Auto-merge ({autoMerge} matches × ₹15,000)</p>
              <p className="text-2xl font-black">₹{(autoMerge * 15000).toLocaleString()}</p>
            </div>
            <div>
              <p className="text-blue-200 text-sm">Reviewed ({humanReview} matches × ₹5,000)</p>
              <p className="text-2xl font-black">₹{(humanReview * 5000).toLocaleString()}</p>
            </div>
            <div className="border-t border-white/20 pt-4">
              <p className="text-blue-200 text-sm">Total Estimated Annual Savings</p>
              <p className="text-4xl font-black text-yellow-400">₹{(potentialSavings / 100000).toFixed(1)}L+</p>
              <p className="text-blue-300 text-xs mt-1">Scaled: ₹200–400 Cr at enterprise level</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
