// Settings: API key, AnkiConnect connection, and data notes.

import { useState } from 'react';
import { useStore } from '../state/store';
import { ankiConnect } from '../lib/anki';
import { notificationsSupported, requestNotificationPermission } from '../hooks/useStreakReminder';

export default function SettingsView() {
  const { settings, updateSettings } = useStore();
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [ankiUrl, setAnkiUrl] = useState(settings.ankiConnectUrl);
  const [reminders, setReminders] = useState(settings.remindersEnabled);
  const [reminderHour, setReminderHour] = useState(settings.reminderHour);
  const [notifStatus, setNotifStatus] = useState(
    notificationsSupported() ? Notification.permission : 'unsupported',
  );
  const [saved, setSaved] = useState(false);
  const [ankiStatus, setAnkiStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [testing, setTesting] = useState(false);

  function current() {
    return {
      apiKey: apiKey.trim(),
      ankiConnectUrl: ankiUrl.trim() || 'http://127.0.0.1:8765',
      remindersEnabled: reminders,
      reminderHour: Math.min(23, Math.max(0, reminderHour)),
    };
  }

  function save() {
    updateSettings(current());
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function toggleReminders() {
    if (!reminders) {
      const perm = await requestNotificationPermission();
      setNotifStatus(perm);
      if (perm !== 'granted') return; // keep off if the browser said no
    }
    const next = !reminders;
    setReminders(next);
    updateSettings({ ...current(), remindersEnabled: next });
  }

  async function testAnki() {
    setTesting(true);
    setAnkiStatus(null);
    // Test against the URL currently in the box.
    updateSettings(current());
    try {
      const version = await ankiConnect.ping();
      const deckNames = await ankiConnect.deckNames();
      setAnkiStatus({ ok: true, msg: `Connected (AnkiConnect v${version}). ${deckNames.length} deck(s) found: ${deckNames.slice(0, 5).join(', ')}${deckNames.length > 5 ? '…' : ''}` });
    } catch (e) {
      setAnkiStatus({ ok: false, msg: e instanceof Error ? e.message : String(e) });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div style={{ maxWidth: 680 }}>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <div className="sub">Keys and integrations</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Anthropic API key</h3>
        <p className="muted" style={{ fontSize: 13 }}>
          Powers summaries, flashcards, quizzes, tutoring and screenshot explanation.
          Get a key from <b>platform.claude.com</b>. The key is stored only in this browser
          and sent only to the Anthropic API.
        </p>
        <label className="field">
          <span>API key</span>
          <input
            type="password"
            value={apiKey}
            placeholder="sk-ant-…"
            onChange={(e) => setApiKey(e.target.value)}
          />
        </label>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Anki integration</h3>
        <p className="muted" style={{ fontSize: 13 }}>
          Two ways to get cards into Anki:
        </p>
        <ol className="muted" style={{ fontSize: 13, paddingLeft: 20 }}>
          <li><b>File export</b> (always works): download the Anki-compatible .txt from any deck and use <i>File → Import</i> in Anki. Nested subdecks like <code>Physics::Electricity::Capacitors</code> are created automatically.</li>
          <li><b>AnkiConnect</b> (direct push): install the AnkiConnect add-on (code <code>2055492159</code>) in Anki, keep Anki open, and add <code>{window.location.origin}</code> to the add-on’s <code>webCorsOriginList</code> config. Then “Send to Anki” pushes cards straight into your decks, and Anki’s sync sends them to AnkiWeb.</li>
        </ol>
        <p className="faint">
          Direct AnkiWeb access isn’t possible — AnkiWeb has no public API — so syncing to your
          AnkiWeb account always goes through the local Anki app.
        </p>
        <label className="field">
          <span>AnkiConnect URL</span>
          <input type="text" value={ankiUrl} onChange={(e) => setAnkiUrl(e.target.value)} />
        </label>
        <div className="row">
          <button className="btn" disabled={testing} onClick={() => void testAnki()}>
            {testing ? <><span className="spinner" /> Testing…</> : 'Test connection'}
          </button>
          {ankiStatus && (
            <span className={ankiStatus.ok ? 'ok-text' : 'error-text'}>{ankiStatus.msg}</span>
          )}
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Streak reminders</h3>
        <p className="muted" style={{ fontSize: 13 }}>
          If you haven’t studied by the chosen hour, the app warns you on the dashboard
          and (optionally) sends a browser notification so your streak doesn’t die at
          midnight. Notifications fire while the app is open in a tab.
        </p>
        <div className="row" style={{ marginBottom: 10 }}>
          <button className={`btn ${reminders ? 'primary' : ''}`} onClick={() => void toggleReminders()} disabled={notifStatus === 'unsupported'}>
            {reminders ? '🔔 Notifications on' : '🔕 Notifications off'}
          </button>
          {notifStatus === 'unsupported' && <span className="faint">This browser doesn’t support notifications.</span>}
          {notifStatus === 'denied' && <span className="error-text">Notifications are blocked in your browser settings.</span>}
        </div>
        <label className="field" style={{ maxWidth: 260 }}>
          <span>Remind me after (hour of day, 0–23)</span>
          <input
            type="number"
            min={0}
            max={23}
            value={reminderHour}
            onChange={(e) => setReminderHour(Number(e.target.value))}
          />
        </label>
        <p className="faint">
          Default 18 — i.e. from 6&nbsp;pm onward you’ll get one reminder per day if your streak is at risk.
        </p>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Your data</h3>
        <p className="muted" style={{ fontSize: 13 }}>
          All files, summaries, decks and progress are stored locally in this browser
          (IndexedDB) — nothing is uploaded except the material sent to the Anthropic API
          when you run an AI action. Account sign-in and cross-device cloud sync are on the
          roadmap; until then, use the export buttons to take content with you.
        </p>
      </div>

      <div className="row">
        <button className="btn primary" onClick={save}>Save settings</button>
        {saved && <span className="ok-text">Saved ✓</span>}
      </div>
    </div>
  );
}
