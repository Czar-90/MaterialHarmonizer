import React, { useState } from 'react';
import { Cpu, CheckCircle2, XCircle, AlertCircle, Layers, Link2Off, ChevronDown, ChevronRight, X, Download } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function AppAIResolution({ matchData, materials, onUpdate, onGoToUpload }) {
  const [activeTab, setActiveTab] = useState('human_review');
  const [loading, setLoading] = useState({});
  const [expandedCards, setExpandedCards] = useState({});

  const clusters = matchData?.clusters || [];
  const singletons = matchData?.singletons || [];

  const autoMerged = clusters.filter(c => c.status === 'auto_merged');
  const humanReview = clusters.filter(c => c.status === 'human_review');
  const approved = clusters.filter(c => c.status === 'approved');
  const rejected = clusters.filter(c => c.status === 'rejected');

  const handleAction = async (clusterId, action, materialId = null, notes = '') => {
    const key = materialId ? `${clusterId}-${materialId}` : clusterId;
    setLoading(l => ({ ...l, [key]: true }));
    try {
      const res = await axios.post(`${API_URL}/api/validate-match`, { 
        clusterId, 
        action,
        materialId,
        notes
      });
      
      const newClusters = [...clusters];
      
      if (action === 'eject_member' || action === 'reject_cluster') {
        const cIdx = newClusters.findIndex(c => c.cluster_id === clusterId);
        if (cIdx !== -1) {
          // Both actions require full state sync from API to be perfectly clean
          // (because we need the newly moved singletons, and recomputed stats from backend)
          const fresh = await axios.get(`${API_URL}/api/matches?limit=500`);
          onUpdate({
            clusters: fresh.data.clusters || [],
            singletons: fresh.data.singletons || []
          });
          toast.success(res.data.message || `Action successful`);
          setLoading(l => ({ ...l, [key]: false }));
          return;
        }
      } else if (action === 'approve_cluster') {
        // Just patch the status locally
        const fresh = await axios.get(`${API_URL}/api/matches?limit=500`);
        onUpdate({
          clusters: fresh.data.clusters || [],
          singletons: fresh.data.singletons || []
        });
        toast.success('Cluster Approved');
      }

    } catch (err) {
      toast.error('Action failed: ' + (err.response?.data?.error || err.message));
    } finally {
      setLoading(l => ({ ...l, [key]: false }));
    }
  };

  const handleExport = async (format) => {
    try {
      const res = await axios.get(`${API_URL}/api/export-mapping?format=${format}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `material_clusters.${format}`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('Export failed');
    }
  };

  const toggleExpand = (id) => {
    setExpandedCards(prev => ({ ...prev, [id]: !prev[id] }));
  };

  if (clusters.length === 0 && singletons.length === 0) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 360, gap: 16 }}>
        <Cpu size={48} color="var(--text-tertiary)" />
        <h3 style={{ fontSize: '1.125rem', fontWeight: 600, color: 'var(--text-primary)' }}>No Matches Yet</h3>
        <button className="btn btn-primary" onClick={onGoToUpload} style={{ marginTop: 8 }}>Go to Upload</button>
      </div>
    );
  }

  // Choose which list to render based on tab
  let displayList = [];
  if (activeTab === 'human_review') displayList = humanReview;
  else if (activeTab === 'auto_merged') displayList = autoMerged;
  else if (activeTab === 'approved') displayList = approved;

  return (
    <div>
      {/* ── Stats Header ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 16, marginBottom: 24 }}>
        <div className="glass-panel" style={{ padding: '16px' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', textTransform: 'uppercase', fontWeight: 600 }}>Total Clusters</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: 4 }}>{clusters.length}</div>
        </div>
        <div className="glass-panel" style={{ padding: '16px' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', textTransform: 'uppercase', fontWeight: 600 }}>Auto-Merged (≥90%)</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--success)', marginTop: 4 }}>{autoMerged.length}</div>
        </div>
        <div className="glass-panel" style={{ padding: '16px', border: '1px solid var(--warning)' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', textTransform: 'uppercase', fontWeight: 600 }}>Human Review (70-89%)</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--warning)', marginTop: 4 }}>{humanReview.length}</div>
        </div>
        <div className="glass-panel" style={{ padding: '16px' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', textTransform: 'uppercase', fontWeight: 600 }}>Approved</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--accent-primary)', marginTop: 4 }}>{approved.length}</div>
        </div>
        <div className="glass-panel" style={{ padding: '16px' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', textTransform: 'uppercase', fontWeight: 600 }}>Unmatched</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-tertiary)', marginTop: 4 }}>{singletons.length}</div>
        </div>
      </div>

      {/* ── Tabs & Export ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, borderBottom: '1px solid var(--border-color)' }}>
        <div style={{ display: 'flex', gap: 24 }}>
          <div 
            style={{ padding: '12px 0', borderBottom: activeTab === 'human_review' ? '2px solid var(--warning)' : '2px solid transparent', color: activeTab === 'human_review' ? 'var(--warning)' : 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
            onClick={() => setActiveTab('human_review')}
          >
            <AlertCircle size={16} /> Human Review ({humanReview.length})
          </div>
          <div 
            style={{ padding: '12px 0', borderBottom: activeTab === 'auto_merged' ? '2px solid var(--success)' : '2px solid transparent', color: activeTab === 'auto_merged' ? 'var(--success)' : 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
            onClick={() => setActiveTab('auto_merged')}
          >
            <CheckCircle2 size={16} /> Auto-Merged ({autoMerged.length})
          </div>
          <div 
            style={{ padding: '12px 0', borderBottom: activeTab === 'approved' ? '2px solid var(--accent-primary)' : '2px solid transparent', color: activeTab === 'approved' ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
            onClick={() => setActiveTab('approved')}
          >
            <CheckCircle2 size={16} /> Approved ({approved.length})
          </div>
          <div 
            style={{ padding: '12px 0', borderBottom: activeTab === 'singletons' ? '2px solid var(--text-tertiary)' : '2px solid transparent', color: activeTab === 'singletons' ? 'var(--text-primary)' : 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
            onClick={() => setActiveTab('singletons')}
          >
            <Link2Off size={16} /> Unmatched ({singletons.length})
          </div>
        </div>
        
        <div style={{ display: 'flex', gap: 12, paddingBottom: 8 }}>
          <button className="btn btn-outline" onClick={() => handleExport('csv')}><Download size={14}/> CSV</button>
          <button className="btn btn-outline" onClick={() => handleExport('json')}><Download size={14}/> JSON</button>
        </div>
      </div>

      {/* ── Content ── */}
      {activeTab === 'singletons' ? (
        <div className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Description</th>
                <th>CPSE</th>
                <th>Specs</th>
                <th>Provenance</th>
              </tr>
            </thead>
            <tbody>
              {singletons.map((s, i) => (
                <tr key={i}>
                  <td style={{ fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{s.code}</td>
                  <td style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{s.desc}</td>
                  <td><span className="badge badge-primary">{s.cpse}</span></td>
                  <td style={{ color: 'var(--text-tertiary)', fontSize: '0.8125rem' }}>{s.specs}</td>
                  <td>
                    {s.ejected_from_cluster ? (
                      <span className="badge badge-warning" title={s.ejection_reason} style={{ cursor: 'help' }}>
                        Ejected from {s.ejected_from_cluster}
                      </span>
                    ) : (
                      <span className="badge" style={{ background: 'var(--bg-secondary)', color: 'var(--text-tertiary)' }}>No matches</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {displayList.map(cluster => {
            const isAuto = cluster.status === 'auto_merged';
            const isApproved = cluster.status === 'approved';
            
            // Auto-merged are collapsed by default, human-review expanded by default
            const isExpanded = expandedCards[cluster.cluster_id] !== undefined ? expandedCards[cluster.cluster_id] : !isAuto;
            
            const scoreColor = cluster.min_internal_score >= 0.90 ? 'var(--success)' : 'var(--warning)';
            const scoreBg = cluster.min_internal_score >= 0.90 ? 'var(--success-light)' : 'var(--warning-light)';

            return (
              <div key={cluster.cluster_id} className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
                {/* Card Header */}
                <div 
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', background: 'var(--bg-secondary)', cursor: 'pointer', borderBottom: isExpanded ? '1px solid var(--border-color)' : 'none' }}
                  onClick={() => toggleExpand(cluster.cluster_id)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    {isExpanded ? <ChevronDown size={18} color="var(--text-tertiary)" /> : <ChevronRight size={18} color="var(--text-tertiary)" />}
                    <div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>{cluster.cluster_id} • {cluster.member_count} Members</div>
                      <div style={{ fontSize: '1.125rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'monospace' }}>{cluster.recommended_nmc}</div>
                    </div>
                  </div>
                  
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div style={{ padding: '4px 12px', background: scoreBg, color: scoreColor, borderRadius: 20, fontSize: '0.8125rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Layers size={14} /> Min Score: {(cluster.min_internal_score * 100).toFixed(1)}%
                    </div>
                  </div>
                </div>

                {/* Card Body */}
                {isExpanded && (
                  <div style={{ padding: 20 }}>
                    {/* Weakest Link Warning */}
                    {cluster.status === 'human_review' && cluster.weakest_pair && (
                      <div style={{ padding: 16, background: '#FEF9C3', border: '1px solid #FEF08A', borderRadius: 8, marginBottom: 20 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#A16207', fontWeight: 700, marginBottom: 8, fontSize: '0.875rem' }}>
                          <AlertCircle size={16} /> Weakest Link Detected
                        </div>
                        <div style={{ fontSize: '0.8125rem', color: '#854D0E', marginBottom: 8 }}>
                          Reason: <strong>{cluster.weakest_pair.reason}</strong>
                        </div>
                        <div style={{ display: 'flex', gap: 16 }}>
                          {cluster.members.filter(m => String(m.material_id) === String(cluster.weakest_pair.material1_id) || String(m.material_id) === String(cluster.weakest_pair.material2_id)).map((m, i) => (
                            <div key={i} style={{ flex: 1, background: 'rgba(255,255,255,0.6)', padding: '8px 12px', borderRadius: 6, border: '1px dashed #FDE047' }}>
                              <div style={{ fontSize: '0.7rem', color: '#A16207', fontWeight: 700, fontFamily: 'monospace' }}>{m.code}</div>
                              <div style={{ fontSize: '0.8125rem', color: '#713F12', fontWeight: 500 }}>{m.desc}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Member Table */}
                    <table className="data-table" style={{ border: '1px solid var(--border-color)', borderRadius: 8 }}>
                      <thead style={{ background: 'var(--bg-secondary)' }}>
                        <tr>
                          <th>Code</th>
                          <th>Description</th>
                          <th>CPSE</th>
                          <th>Specs</th>
                          {!isApproved && <th style={{ width: 80 }}>Action</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {cluster.members.map((m, i) => (
                          <tr key={i}>
                            <td style={{ fontFamily: 'monospace', color: 'var(--text-primary)', fontWeight: 600 }}>{m.code}</td>
                            <td style={{ color: 'var(--text-primary)' }}>{m.desc}</td>
                            <td><span className="badge badge-primary">{m.cpse}</span></td>
                            <td style={{ color: 'var(--text-tertiary)', fontSize: '0.8125rem' }}>{m.specs}</td>
                            {!isApproved && (
                              <td>
                                <button 
                                  onClick={() => handleAction(cluster.cluster_id, 'eject_member', m.material_id, 'Reviewer ejected')}
                                  disabled={loading[`${cluster.cluster_id}-${m.material_id}`]}
                                  className="btn btn-outline" 
                                  style={{ padding: '4px 8px', fontSize: '0.75rem', borderColor: 'var(--danger)', color: 'var(--danger)' }}
                                >
                                  {loading[`${cluster.cluster_id}-${m.material_id}`] ? '...' : 'Eject'}
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {/* Action Bar */}
                    {!isApproved && (
                      <div style={{ display: 'flex', gap: 12, marginTop: 20, justifyContent: 'flex-end', borderTop: '1px solid var(--border-color)', paddingTop: 16 }}>
                        <button 
                          className="btn btn-outline"
                          disabled={loading[cluster.cluster_id]}
                          onClick={() => handleAction(cluster.cluster_id, 'reject_cluster', null, 'Reviewer rejected entirely')}
                          style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
                        >
                          <X size={16} /> Reject Cluster
                        </button>
                        <button 
                          className="btn btn-primary"
                          disabled={loading[cluster.cluster_id]}
                          onClick={() => handleAction(cluster.cluster_id, 'approve_cluster')}
                        >
                          <CheckCircle2 size={16} /> Approve Cluster
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          
          {displayList.length === 0 && (
            <div style={{ textAlign: 'center', padding: 48, color: 'var(--text-tertiary)' }}>
              No clusters in this category.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
