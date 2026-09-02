import React, { useState } from 'react';
import { useMutation } from 'react-query';
import toast from 'react-hot-toast';
import axios from 'axios';
import { Package, Search, GitMerge, Filter, ChevronUp, ChevronDown } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function MaterialsList({ materials, onRunMatching }) {
  const [search, setSearch]     = useState('');
  const [cpseFilter, setCpse]   = useState('all');
  const [sortField, setSortField] = useState('cpse');
  const [sortAsc, setSortAsc]   = useState(true);

  const matchMutation = useMutation(
    async () => {
      const res = await axios.post(`${API_URL}/api/match-materials`, { materials });
      return res.data;
    },
    {
      onSuccess: (data) => {
        toast.success(`🎯 Found ${data.matchCount} potential matches`);
        onRunMatching(data.matches);
      },
      onError: (err) => {
        toast.error('Matching failed: ' + (err.response?.data?.error || err.message));
      }
    }
  );

  const cpses = ['all', ...new Set(materials.map(m => m.cpse).filter(Boolean))];

  const sorted = [...materials]
    .filter(m => {
      const q = search.toLowerCase();
      return (
        (!q || m.original_code?.toLowerCase().includes(q) || m.description?.toLowerCase().includes(q)) &&
        (cpseFilter === 'all' || m.cpse === cpseFilter)
      );
    })
    .sort((a, b) => {
      const va = (a[sortField] || '').toString().toLowerCase();
      const vb = (b[sortField] || '').toString().toLowerCase();
      return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
    });

  const toggleSort = (field) => {
    if (sortField === field) setSortAsc(!sortAsc);
    else { setSortField(field); setSortAsc(true); }
  };

  const SortIcon = ({ field }) => (
    sortField === field
      ? (sortAsc ? <ChevronUp className="inline w-3 h-3 ml-1" /> : <ChevronDown className="inline w-3 h-3 ml-1" />)
      : null
  );

  if (materials.length === 0) {
    return (
      <div className="text-center py-20 text-gray-400">
        <Package className="w-16 h-16 mx-auto mb-4 opacity-30" />
        <p className="text-lg font-medium">No materials yet — upload a CSV first</p>
      </div>
    );
  }

  return (
    <div className="animate-slide-up space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <Package className="w-6 h-6 text-blue-600" />
            Uploaded Materials
          </h2>
          <p className="text-gray-500 text-sm mt-1">
            {materials.length} records from {new Set(materials.map(m => m.cpse)).size} CPSEs
          </p>
        </div>
        <button
          onClick={() => matchMutation.mutate()}
          disabled={matchMutation.isLoading}
          className="btn-primary flex items-center gap-2"
        >
          <GitMerge className="w-4 h-4" />
          {matchMutation.isLoading ? 'Running Matcher…' : 'Re-run Matching'}
        </button>
      </div>

      {/* Filters */}
      <div className="card flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by code or description…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-300 focus:border-blue-400 outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-400 flex-shrink-0" />
          <select
            value={cpseFilter}
            onChange={e => setCpse(e.target.value)}
            className="border border-gray-200 rounded-lg text-sm px-3 py-2 focus:ring-2 focus:ring-blue-300 focus:border-blue-400 outline-none"
          >
            {cpses.map(c => <option key={c} value={c}>{c === 'all' ? 'All CPSEs' : c}</option>)}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {[
                  { label: 'Code', field: 'original_code' },
                  { label: 'Description', field: 'description' },
                  { label: 'CPSE', field: 'cpse' },
                  { label: 'Specifications', field: 'specifications' },
                  { label: 'UOM', field: 'uom' },
                  { label: 'Qty', field: 'quantity' },
                  { label: 'Supplier', field: 'supplier' },
                ].map(col => (
                  <th
                    key={col.field}
                    onClick={() => toggleSort(col.field)}
                    className="px-4 py-3 text-left font-semibold text-gray-700 cursor-pointer hover:bg-gray-100 select-none whitespace-nowrap"
                  >
                    {col.label}<SortIcon field={col.field} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sorted.map((mat, idx) => (
                <tr key={idx} className="hover:bg-blue-50/40 transition-colors">
                  <td className="px-4 py-3 font-mono font-semibold text-blue-700 whitespace-nowrap">
                    {mat.original_code}
                  </td>
                  <td className="px-4 py-3 text-gray-800 max-w-xs truncate" title={mat.description}>
                    {mat.description}
                  </td>
                  <td className="px-4 py-3">
                    <span className="badge-blue">{mat.cpse}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-600 max-w-xs truncate text-xs" title={mat.specifications}>
                    {mat.specifications || '—'}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{mat.uom || '—'}</td>
                  <td className="px-4 py-3 text-gray-600">{mat.quantity ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-600 max-w-xs truncate" title={mat.supplier}>
                    {mat.supplier || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-gray-100 text-sm text-gray-500 bg-gray-50">
          Showing {sorted.length} of {materials.length} materials
        </div>
      </div>
    </div>
  );
}
