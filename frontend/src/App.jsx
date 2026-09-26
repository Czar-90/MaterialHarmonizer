import React, { useState } from 'react';
import { QueryClient, QueryClientProvider } from 'react-query';
import { Toaster } from 'react-hot-toast';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/* Landing page (from Take-frontend) */
import LandingPage from './LandingPage';

/* Functional: Upload stays exactly as-is */
import UploadForm from './components/UploadForm';

/* New Take-frontend-styled views wired to real data */
import AppDashboard    from './components/AppDashboard';
import AppAIResolution from './components/AppAIResolution';
import AppMasterCatalog from './components/AppMasterCatalog';

/* Logo */
import matriXLogo from './assets/matrix_logo.jpg';

/* Icons */
import { LayoutDashboard, Cpu, Database, Upload, Github } from 'lucide-react';

import './LandingPage.css';

const queryClient = new QueryClient();

const STEPS = [
  { id: 'dashboard',  label: 'Dashboard',     icon: LayoutDashboard },
  { id: 'upload',     label: 'Upload CSV',    icon: Upload },
  { id: 'resolution', label: 'AI Resolution', icon: Cpu },
  { id: 'catalog',    label: 'Master Catalog', icon: Database },
];

function AppShell() {
  const [view, setView]           = useState('landing');
  const [activeTab, setTab]       = useState('dashboard');
  const [materials, setMaterials] = useState([]);
  const [matchData, setMatchData] = useState({ clusters: [], singletons: [] });

  const handleUploadSuccess = (uploadedMaterials) => {
    setMaterials(uploadedMaterials);
    // Fetch from API to get the new clusters/singletons schema
    axios.get(`${API_URL}/api/matches?limit=500`)
      .then(r => setMatchData({
        clusters: r.data.clusters || [],
        singletons: r.data.singletons || []
      }))
      .catch(() => setMatchData({ clusters: [], singletons: [] }));
    
    setTab('resolution');
  };

  if (view === 'landing') {
    return <LandingPage onLaunch={() => setView('app')} />;
  }

  const topTitle = {
    dashboard:  'System Overview',
    upload:     'Upload Material CSV',
    resolution: 'AI Resolution Engine',
    catalog:    'Master Catalog',
  }[activeTab];

  // Badge count for AI Resolution (number of clusters needing review)
  const pendingCount = matchData.clusters.filter(c => c.status === 'human_review').length;

  return (
    <div className="app-container">

      {/* ── Sidebar ── */}
      <aside className="sidebar">
        <div
          className="sidebar-header"
          onClick={() => setView('landing')}
          title="Back to overview"
        >
          <img
            src={matriXLogo}
            alt="MatriX"
            style={{ width: 30, height: 30, objectFit: 'contain', borderRadius: 5 }}
          />
          <span style={{
            fontSize: '1.125rem',
            fontWeight: 800,
            letterSpacing: '-0.04em',
            background: 'linear-gradient(135deg, #0047AB, #00C4CC)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
          }}>
            MatriX
          </span>
        </div>

        <nav className="nav-menu">
          {STEPS.map(step => {
            const Icon = step.icon;
            const isActive = activeTab === step.id;
            return (
              <div
                key={step.id}
                className={`nav-item ${isActive ? 'active' : ''}`}
                onClick={() => setTab(step.id)}
              >
                <Icon size={18} />
                {step.label}
                {step.id === 'resolution' && pendingCount > 0 && (
                  <span style={{
                    marginLeft: 'auto',
                    background: 'var(--accent-primary)',
                    color: 'white',
                    padding: '1px 8px',
                    borderRadius: 12,
                    fontSize: '0.72rem',
                    fontWeight: 700,
                  }}>
                    {pendingCount}
                  </span>
                )}
              </div>
            );
          })}
        </nav>
      </aside>

      {/* ── Main content ── */}
      <main className="main-content">

        {/* Topbar — no Admin User block */}
        <header className="topbar">
          <div className="topbar-title">{topTitle}</div>
          <div className="topbar-actions">
            <a
              href="https://github.com/Xploit-Ghost/MaterialHarmonizer"
              target="_blank"
              rel="noreferrer"
              style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.875rem', fontWeight: 500, padding: '6px 12px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-primary)', transition: 'all 0.2s' }}
              onMouseEnter={e => e.currentTarget.style.color = 'var(--text-primary)'}
              onMouseLeave={e => e.currentTarget.style.color = 'var(--text-secondary)'}
            >
              <Github size={16} />
              GitHub
            </a>
          </div>
        </header>

        {/* Content */}
        <div className="content-area">
          {activeTab === 'dashboard' && (
            <AppDashboard materials={materials} matchData={matchData} />
          )}
          {activeTab === 'upload' && (
            <UploadForm onSuccess={handleUploadSuccess} />
          )}
          {activeTab === 'resolution' && (
            <AppAIResolution
              matchData={matchData}
              materials={materials}
              onUpdate={setMatchData}
              onGoToUpload={() => setTab('upload')}
            />
          )}
          {activeTab === 'catalog' && (
            <AppMasterCatalog materials={materials} matchData={matchData} />
          )}
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#fff',
            color: '#0F172A',
            border: '1px solid #E2E8F0',
            borderRadius: '8px',
            fontSize: '14px',
          },
          success: { iconTheme: { primary: '#10B981', secondary: '#fff' } },
          error:   { iconTheme: { primary: '#EF4444', secondary: '#fff' } },
        }}
      />
      <AppShell />
    </QueryClientProvider>
  );
}
