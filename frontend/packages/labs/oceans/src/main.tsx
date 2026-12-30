import {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';

import {initializeCore} from '@code-dot-org/core';
import {localizationPlugin} from '@code-dot-org/core/plugins/localization';

import OceansLab from './App';
import {AppMode, type AppModeValue} from './oceans/constants';
import {readSaved, writeSaved} from './oceans/progress';
import {isFreezeActive} from './oceans/testHooks';
import {themeRegistry} from './themes/registry';
// Frame sizing (proportional font-size + 16:9 width clamp).  The studio host
// opts into this same file; the dev harness must too, or it renders at a flat
// 16 px base and diverges from the curriculum path.
import './oceans/styles/oceansLab.css';

/** All playable modes in sequence, used by the mode picker and onContinue handler. */
const APP_MODES: {id: AppModeValue; label: string}[] = [
  {id: AppMode.FishVTrash, label: 'Fish vs Trash'},
  {id: AppMode.FishShort, label: 'Fish Short'},
  {id: AppMode.FishLong, label: 'Fish Long'},
  {id: AppMode.CreaturesVTrash, label: 'Creatures vs Trash'},
  {id: AppMode.CreaturesVTrashDemo, label: 'Creatures Demo'},
];

const selectionKey = 'oceans-demo:v1:selection';

function getInitialSelection() {
  const params = new URLSearchParams(window.location.search);
  const saved = isFreezeActive()
    ? undefined
    : readSaved<{appMode: AppModeValue; themeId: string}>(selectionKey);
  const mode = params.get('mode') ?? saved?.appMode;
  const theme = params.get('theme') ?? saved?.themeId;
  return {
    appMode:
      APP_MODES.find(entry => entry.id === mode)?.id ?? AppMode.FishVTrash,
    themeId: themeRegistry.find(entry => entry.id === theme)?.id ?? 'oceans',
  };
}

/**
 * Dev harness that mirrors a real host application's OceansLab embedding.
 *
 * Layout matches the studio OceansContainer:
 *   - Full-viewport dark blue background.
 *   - OceansLab centred horizontally, sized to a 16:9 aspect ratio.
 *   - content-box sizing reset for #container-react (matches the curriculum
 *     path's Rails defaults; the studio applies the same reset).
 *
 * Compact mode and theme pickers plus URL-param support (?mode=, ?theme=,
 * ?guides=, ?tts=) are
 * added for local development and Playwright testing without changing the
 * dimensions or box-model of the embedded lab.
 */
function DemoShell() {
  const [{appMode, themeId}, setSelection] = useState(getInitialSelection);
  const [endNotice, setEndNotice] = useState<string | null>(null);
  const params = new URLSearchParams(window.location.search);
  const progressKey = isFreezeActive()
    ? undefined
    : `oceans-demo:v1:${themeId}:${appMode}`;

  useEffect(() => {
    if (progressKey) {
      writeSaved(selectionKey, {appMode, themeId});
    }
  }, [progressKey, appMode, themeId]);

  function selectActivity(mode: AppModeValue, theme: string) {
    const selection = {appMode: mode, themeId: theme};
    setSelection(selection);
    if (window.location.protocol !== 'file:') {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', mode);
      url.searchParams.set('theme', theme);
      window.history.replaceState(null, '', url);
    }
  }

  function selectMode(mode: AppModeValue) {
    setEndNotice(null);
    selectActivity(mode, themeId);
  }

  /** Advance to next mode in APP_MODES sequence when the user completes one. */
  function handleContinue() {
    const idx = APP_MODES.findIndex(m => m.id === appMode);
    const next = APP_MODES[idx + 1];
    if (next) {
      selectMode(next.id);
    } else {
      // Without this, Continue on the last mode looks broken here.
      setEndNotice(
        `${APP_MODES[idx]?.label ?? 'This'} is the last activity on this page. On Code.org, Continue goes to the next level.`,
      );
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        backgroundColor: 'rgb(2, 0, 28)',
        color: 'white',
        fontFamily: 'sans-serif',
      }}
    >
      {/* Mode picker — kept small so it doesn't affect the lab's dimensions */}
      <div
        style={{
          flexShrink: 0,
          padding: '6px 10px',
          fontSize: 12,
          opacity: 0.7,
          display: 'flex',
          flexWrap: 'wrap',
          gap: '4px 12px',
        }}
      >
        {APP_MODES.map(m => (
          <label key={m.id} style={{cursor: 'pointer', whiteSpace: 'nowrap'}}>
            <input
              type="radio"
              name="mode"
              value={m.id}
              checked={appMode === m.id}
              onChange={() => selectMode(m.id)}
            />{' '}
            {m.label}
          </label>
        ))}
        <label>
          Theme{' '}
          <select
            value={themeId}
            onChange={event => selectActivity(appMode, event.target.value)}
          >
            {themeRegistry.map(theme => (
              <option key={theme.id} value={theme.id}>
                {theme.name}
              </option>
            ))}
          </select>
        </label>
        {endNotice && (
          <span role="status" style={{flexBasis: '100%'}}>
            {endNotice}
          </span>
        )}
      </div>

      {/* Lab area — mirrors the studio OceansContainer exactly: same shell /
          frame classes, so the proportional font-size and 16:9 width clamp
          match the curriculum path. */}
      <div className="oceans-lab-shell">
        <div className="oceans-lab-frame">
          <OceansLab
            appMode={appMode}
            themeId={themeId}
            progressKey={progressKey}
            guides={params.get('guides') ?? undefined}
            textToSpeechLocale={params.get('tts') ?? undefined}
            onContinue={handleContinue}
          />
        </div>
      </div>
    </div>
  );
}

export function mountOceans(): void {
  initializeCore({plugins: [localizationPlugin]});
  createRoot(document.getElementById('root')!).render(<DemoShell />);
}
