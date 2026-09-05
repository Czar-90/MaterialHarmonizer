import React, { useState } from 'react';
import { useMutation } from 'react-query';
import toast from 'react-hot-toast';
import axios from 'axios';
import { Package, Search, GitMerge, Filter, ChevronUp, ChevronDown } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function MaterialsList({ materials, onRunMatching }) {
  const [search, setSearch]       = useState('');
  const [cpseFilter, setCpse]     = useState('all');
  const [sortField, setSortField] = useState('cpse');
  const [sortAsc, setSortAsc]     = useState(true);

  const matchMutation = useMutation(
    async () => {
      const res = await axios.post(`${API_URL}/api/match-materials`, { materials });
      return res.data;
    },
    {
      onSuccess: (data) => {
        toast.success(`Found ${data.matchCount} potential matches`);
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

  const SortIcon = ({ field }) =>
    sortField === field
      ? (sortAsc
        ? <ChevronUp className="inline w-3 h-3 ml-1 text-copper" />
        : <ChevronDown className="inline w-3 h-3 ml-1 text-copper" />)
      : null;

  if (materials.length === 0) {
    return (
      <div className="text-center py-24">
        <Package className="w-14 h-14 mx-auto mb-4 text-smoke" />
        <p className="text-fog" style={{ fontSize: 16 }}>No materials yet — upload a CSV first</p>
      </div>
    );
  }

  return (
    <div className="animate-slide-up space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-paper-white font-medium flex items-center gap-2" style={{ fontSize: 28 }}>
            <Package className="w-6 h-6 text-copper" />
            Uploaded Materials
          </h2>
          <p className="text-fog mt-1" style={{ fontSize: 14 }}>
            {materials.length} records from {new Set(materials.map(m => m.cpse)).size} CPSEs
          </p>
        </div>
        <button
          id="rerun-matching-btn"
          onClick={() => matchMutation.mutate()}
          disabled={matchMutation.isLoading}
          className="btn-secondary flex items-center gap-2"
        >
          <GitMerge className="w-4 h-4" />
          {matchMutation.isLoading ? 'Running Matcher…' : 'Re-run Matching'}
        </button>
      </div>

      {/* Filters */}
      <div
        className="flex flex-col sm:flex-row gap-3 p-4 rounded-xl"
        style={{ background: 'var(--surface-panel)', border: '1px solid var(--color-graphite)' }}
      >
        <div className="relative flex-1">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5"
            style={{ color: 'var(--color-ash)' }}
          />
          <input
            type="text"
            placeholder="Search by code or description…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="input-obsidian"
            style={{ paddingLeft: 36 }}
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-ash flex-shrink-0" />
          <select
            value={cpseFilter}
            onChange={e => setCpse(e.target.value)}
            className="input-obsidian"
            style={{ width: 'auto', paddingRight: 32 }}
          >
            {cpses.map(c => <option key={c} value={c}>{c === 'all' ? 'All CPSEs' : c}</option>)}
          </select>
        </div>
      </div>

      {/* Table */}
      <div
        className="overflow-hidden rounded-xl"
        style={{ border: '1px solid var(--color-graphite)' }}
      >
        <div className="overflow-x-auto">
          <table className="table-obsidian">
            <thead>
              <tr>
                {[
                  { label: 'Code',          field: 'original_code' },
                  { label: 'Description',   field: 'description' },
                  { label: 'CPSE',          field: 'cpse' },
                  { label: 'Specifications',field: 'specifications' },
                  { label: 'UOM',           field: 'uom' },
                  { label: 'Qty',           field: 'quantity' },
                  { label: 'Supplier',      field: 'supplier' },
                ].map(col => (
                  <th
                    key={col.field}
                    onClick={() => toggleSort(col.field)}
                    className="cursor-pointer hover:text-mist select-none transition-colors"
                  >
                    {col.label}<SortIcon field={col.field} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((mat, idx) => (
                <tr key={idx}>
                  <td>
                    <span
                      className="font-mono font-medium"
                      style={{ color: 'var(--color-copper)', fontSize: 13 }}
                    >
                      {mat.original_code}
                    </span>
                  </td>
                  <td className="max-w-xs truncate text-bone" title={mat.description}>
                    {mat.description}
                  </td>
                  <td>
                    <span className="badge badge-blue">{mat.cpse}</span>
                  </td>
                  <td
                    className="max-w-xs truncate"
                    style={{ fontSize: 12, color: 'var(--color-ash)' }}
                    title={mat.specifications}
                  >
                    {mat.specifications || '—'}
                  </td>
                  <td>{mat.uom || '—'}</td>
                  <td>{mat.quantity ?? '—'}</td>
                  <td className="max-w-xs truncate" title={mat.supplier}>
                    {mat.supplier || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div
          className="px-4 py-3 flex items-center justify-between"
          style={{
            borderTop: '1px solid var(--color-graphite)',
            background: 'var(--surface-panel)',
          }}
        >
          <span className="text-ash" style={{ fontSize: 13 }}>
            Showing {sorted.length} of {materials.length} materials
          </span>
        </div>
      </div>
    </div>
  );
}
