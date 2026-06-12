import { useState } from 'react';
import { useStore, type View } from './state/store';
import { useStreakReminder } from './hooks/useStreakReminder';
import Dashboard from './views/Dashboard';
import Library from './views/Library';
import FileView from './views/FileView';
import Search from './views/Search';
import SettingsView from './views/Settings';

const NAV: { view: View; label: string; ico: string }[] = [
  { view: { name: 'dashboard' }, label: 'Dashboard', ico: '◉' },
  { view: { name: 'library' }, label: 'Library', ico: '▤' },
  { view: { name: 'search' }, label: 'Search', ico: '⌕' },
  { view: { name: 'settings' }, label: 'Settings', ico: '⚙' },
];

export default function App() {
  const { ready, view, setView, files, activity, settings } = useStore();
  const [menuOpen, setMenuOpen] = useState(false);

  useStreakReminder(activity, settings);

  if (!ready) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', height: '100vh' }}>
        <div className="row"><span className="spinner" /> <span className="muted">Loading your library…</span></div>
      </div>
    );
  }

  const go = (v: View) => {
    setView(v);
    setMenuOpen(false);
  };

  const recent = files.slice(0, 6);

  return (
    <div className="app">
      <nav className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand"><span className="orb" /> Lumen Study</div>
        {NAV.map((n) => (
          <button
            key={n.label}
            className={`nav-item ${view.name === n.view.name ? 'active' : ''}`}
            onClick={() => go(n.view)}
          >
            <span className="ico">{n.ico}</span> {n.label}
          </button>
        ))}
        {recent.length > 0 && (
          <>
            <div className="sidebar-section">Recent files</div>
            {recent.map((f) => (
              <button
                key={f.id}
                className="sidebar-file"
                title={f.name}
                onClick={() => go({ name: 'file', fileId: f.id, tab: 'overview' })}
              >
                {f.name}
              </button>
            ))}
          </>
        )}
      </nav>

      {menuOpen && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 55 }}
          onClick={() => setMenuOpen(false)}
        />
      )}

      <main className="main">
        {view.name === 'dashboard' && <Dashboard />}
        {view.name === 'library' && <Library />}
        {view.name === 'search' && <Search />}
        {view.name === 'settings' && <SettingsView />}
        {view.name === 'file' && <FileView fileId={view.fileId} tab={view.tab} />}
      </main>

      <button className="menu-btn" onClick={() => setMenuOpen((o) => !o)} aria-label="Menu">
        {menuOpen ? '✕' : '☰'}
      </button>
    </div>
  );
}
