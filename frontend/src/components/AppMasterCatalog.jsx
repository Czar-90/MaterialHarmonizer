import React, { useState } from 'react';
import { Database, Search, Download, Filter } from 'lucide-react';

export default function AppMasterCatalog({ materials, matchData }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const PER_PAGE = 10;
  
  const clusters = matchData?.clusters || [];
  const singletons = matchData?.singletons || [];

  // Build catalog rows from real materials
  const catalogRows = materials.map(mat => {
    const code = mat.original_code || mat.Material_Code || '—';
    const matId = mat.id || code;
    
    const matClusters = clusters.filter(c => 
      c.members.some(m => String(m.material_id) === String(matId) || String(m.code) === String(code))
    );
    
    const standardized = matClusters.some(c => c.status === 'approved' || c.status === 'auto_merged');
    const status = standardized ? 'Standardized' : matClusters.length > 0 ? 'Pending Review' : 'Uploaded';
    
    return {
      code,
      desc: mat.description || mat.Description || '—',
      cpse: mat.cpse || mat.CPSE || '—',
      uom:  mat.uom  || mat.UOM  || '—',
      matches: matClusters.length > 0 ? matClusters.reduce((sum, c) => sum + c.member_count - 1, 0) : 0,
      status,
    };
  });

  const filtered = catalogRows.filter(r =>
    !search ||
    r.code.toLowerCase().includes(search.toLowerCase()) ||
    r.desc.toLowerCase().includes(search.toLowerCase()) ||
    r.cpse.toLowerCase().includes(search.toLowerCase())
  );

  const totalPages = Math.ceil(filtered.length / PER_PAGE);
  const rows = filtered.slice(page * PER_PAGE, (page + 1) * PER_PAGE);

  const handleExport = () => {
    const csv = [
      ['Code', 'Description', 'CPSE', 'UOM', 'Matches', 'Status'].join(','),
      ...filtered.map(r => [r.code, `"${r.desc}"`, r.cpse, r.uom, r.matches, r.status].join(','))
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'material_catalog.csv';
    a.click();
  };

  if (materials.length === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 360, gap: 16 }}>
        <Database size={48} color="var(--text-tertiary)" />
        <h3 style={{ fontSize: '1.125rem', fontWeight: 600, color: 'var(--text-primary)' }}>No Materials Yet</h3>
        <p style={{ color: 'var(--text-secondary)' }}>Upload a CSV to populate the master catalog.</p>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <h2 style={{ fontSize: '1.125rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-primary)', marginBottom: 4 }}>
            <Database size={20} color="var(--accent-primary)" />
            National Material Master Catalog
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            Unified repository of all standardized materials across participating CPSEs.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-outline" onClick={handleExport}>
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="glass-panel" style={{ padding: 0, overflow: 'hidden', marginBottom: 20 }}>
        <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border-color)', display: 'flex', gap: 12 }}>
          <div style={{ flex: 1, position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input
              type="text"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(0); }}
              placeholder="Search by code, description, or CPSE..."
              style={{
                width: '100%', padding: '9px 12px 9px 38px',
                background: 'var(--bg-secondary)', border: '1px solid var(--border-color)',
                borderRadius: 6, color: 'var(--text-primary)', outline: 'none', fontSize: '0.875rem'
              }}
            />
          </div>
        </div>

        {/* Table */}
        <div className="data-table-wrapper" style={{ border: 'none', borderRadius: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Material Code</th>
                <th>Description</th>
                <th>CPSE</th>
                <th>UOM</th>
                <th>Matches</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: 32 }}>
                    No results for "{search}"
                  </td>
                </tr>
              ) : rows.map((row, i) => (
                <tr key={i}>
                  <td style={{ fontWeight: 600, color: 'var(--accent-primary)', fontFamily: 'monospace' }}>{row.code}</td>
                  <td style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.desc}>{row.desc}</td>
                  <td>
                    <span className="badge badge-primary">{row.cpse}</span>
                  </td>
                  <td style={{ color: 'var(--text-secondary)' }}>{row.uom}</td>
                  <td>
                    {row.matches > 0
                      ? <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ width: 60, height: 5, background: 'var(--border-color)', borderRadius: 3, overflow: 'hidden' }}>
                            <div style={{ width: `${Math.min((row.matches / 5) * 100, 100)}%`, height: '100%', background: 'var(--accent-primary)' }} />
                          </div>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{row.matches}</span>
                        </div>
                      : <span style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>—</span>
                    }
                  </td>
                  <td>
                    <span className={`badge ${
                      row.status === 'Standardized' ? 'badge-success' :
                      row.status === 'Pending Review' ? 'badge-warning' : 'badge-primary'
                    }`}>{row.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
          <span>Showing {page * PER_PAGE + 1}–{Math.min((page + 1) * PER_PAGE, filtered.length)} of {filtered.length} entries</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-outline" style={{ padding: '4px 12px', fontSize: '0.8125rem' }} disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</button>
            <button className="btn btn-outline" style={{ padding: '4px 12px', fontSize: '0.8125rem' }} disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}>Next</button>
          </div>
        </div>
      </div>
    </div>
  );
}
