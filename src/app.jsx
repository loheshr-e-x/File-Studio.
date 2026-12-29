import { useEffect, useRef, useState } from 'preact/hooks';
import { useSignalEffect } from '@preact/signals';
import { handleDroppedItem, openLocalFile } from './router';
import { tabs, activeTabId, activeTab, closeTab, formatBytes, isLoading, isPresenting, togglePresentMode } from './store';
import { isOfficeRuntimeReady, officeStatus, sendOfficeMessage, startOfficeRuntime } from './utils/officeRuntime';
import { PresentOverlay } from './components/PresentOverlay';
import { ZoomLogo } from './components/ZoomLogo';
import { OfficeEngine } from './engines/OfficeEngine';
import { HexEngine } from './engines/HexEngine';
import { CodeEngine } from './engines/CodeEngine';
import { MediaEngine } from './engines/MediaEngine';
import { PdfEngine } from './engines/PdfEngine';
import { ArchiveEngine } from './engines/ArchiveEngine';

const iconPaths = {
  code: 'm8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18',
  search: 'M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5m-3 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  moon: 'M20.8 14.2A9 9 0 0 1 9.8 3.2a9 9 0 1 0 11 11Z',
  plus: 'M12 5v14M5 12h14',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5',
  download: 'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',
  folder: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
  file: 'M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10Zm0 0v7h7',
  right: 'm9 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  close: 'm6 6 12 12M18 6 6 18',
  panel: 'M3 5h18v14H3zM9 5v14',
  keyboard: 'M3 6h18v12H3zM6 10h1m3 0h1m3 0h1m3 0h1M6 14h1m3 0h7',
  branch: 'M6 6v12m0-6h6a6 6 0 0 0 6-6'
};

function Icon({ name, size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="studio-icon"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}

function FileIcon({ name }) {
  const extension = name.split('.').pop()?.toLowerCase();
  if (['js', 'jsx', 'ts', 'tsx'].includes(extension)) {
    return <span className={`file-type file-type-${extension}`}>{extension.slice(0, 2).toUpperCase()}</span>;
  }
  if (extension === 'json') return <span className="file-type file-type-json">{'{}'}</span>;
  return <Icon name={extension === 'css' ? 'code' : 'file'} size={17} />;
}

export function App() {
  const mainRef = useRef(null);
  const workspaceTouchStartRef = useRef(null);
  const [theme, setTheme] = useState('dark');
  const [explorerOpen, setExplorerOpen] = useState(true);
  const [mobileExplorerOpen, setMobileExplorerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const currentTab = activeTab.value;
  const openTabs = tabs.value;

  useEffect(() => {
    startOfficeRuntime().catch((error) => {
      console.error('Office runtime initialization failed:', error);
    });
  }, []);

  useEffect(() => {
    const canvas = document.getElementById('qtcanvas');
    const wrapper = canvas?.parentElement;
    if (!canvas || !wrapper) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width <= 0 || height <= 0) continue;

        const dpr = window.devicePixelRatio || 1;
        const pixelWidth = Math.floor(width * dpr);
        const pixelHeight = Math.floor(height * dpr);
        if (canvas.width === pixelWidth && canvas.height === pixelHeight) continue;

        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        window.dispatchEvent(new Event('resize'));
      }
    });

    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setMobileExplorerOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const matchingTabs = openTabs.filter((tab) =>
    tab.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  function activateTab(tabId) {
    activeTabId.value = tabId;
    setMobileExplorerOpen(false);
    setSearchOpen(false);
  }

  async function presentActiveFile() {
    const isPresentation = currentTab?.engineType === 'office' && /\.(pptx?|odp)$/i.test(currentTab.name);
    if (isPresentation && !isPresenting.value) {
      sendOfficeMessage({ cmd: 'command', tabId: currentTab.id, command: '.uno:Sidebar' });
      sendOfficeMessage({ cmd: 'command', tabId: currentTab.id, command: '.uno:FirstPage' });
    }

    await togglePresentMode(mainRef.current);
    if (isPresentation && isPresenting.value && isOfficeRuntimeReady()) {
      document.getElementById('qtcanvas')?.focus();
      window.dispatchEvent(new Event('resize'));
    }
  }

  function handleWorkspaceTouchStart(event) {
    if (
      isPresenting.value ||
      !currentTab?.nav ||
      ['code', 'hex'].includes(currentTab.engineType) ||
      event.touches.length !== 1
    ) {
      workspaceTouchStartRef.current = null;
      return;
    }
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest('button, input, textarea, select, [contenteditable="true"]')
    ) {
      workspaceTouchStartRef.current = null;
      return;
    }
    workspaceTouchStartRef.current = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY
    };
  }

  function handleWorkspaceTouchEnd(event) {
    const touchStart = workspaceTouchStartRef.current;
    workspaceTouchStartRef.current = null;
    if (!touchStart || event.changedTouches.length !== 1 || isPresenting.value) return;

    const deltaX = event.changedTouches[0].clientX - touchStart.x;
    const deltaY = event.changedTouches[0].clientY - touchStart.y;
    if (Math.abs(deltaX) <= 60 || Math.abs(deltaX) <= Math.abs(deltaY) * 1.5) return;

    const navigation = activeTab.value?.nav;
    if (activeTab.value?.engineType === 'code' || activeTab.value?.engineType === 'hex') return;
    if (deltaX < 0) navigation?.onNext?.();
    else navigation?.onPrev?.();
  }

  return (
    <div
      className="studio-shell"
      data-theme={theme}
      onDragOver={(event) => event.preventDefault()}
      onDrop={async (event) => {
        event.preventDefault();
        const items = Array.from(event.dataTransfer?.items || []);
        await Promise.all(items.map(handleDroppedItem));
      }}
    >
      <header className="studio-header">
        <div className="studio-header-inner">
          <div className="studio-brand">
            <ZoomLogo />
            <span>Makdini File Studio<span className="brand-period">.</span></span>
          </div>
          <button className="studio-search-trigger" onClick={() => setSearchOpen(true)}>
            <Icon name="search" size={17} />
            <span>Find an open file…</span>
          </button>
          <div className="studio-header-actions">
            <button className="studio-icon-button mobile-search-button" onClick={() => setSearchOpen(true)} aria-label="Find an open file">
              <Icon name="search" />
            </button>
            <button
              className="studio-button studio-button-secondary theme-button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} />
              <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
            </button>
          </div>
        </div>
      </header>

      <div className="studio-page">
        {!openTabs.length && (
          <section className="workspace-heading" aria-labelledby="page-title">
            <div>
              <div className="workspace-kicker"><span /> Workspace</div>
              <h1 id="page-title">File editor</h1>
              <p>Open, edit, and save files right in your browser.</p>
            </div>
            <button className="studio-button studio-button-secondary" onClick={openLocalFile}>
              <Icon name="upload" size={16} />
              Open files
            </button>
          </section>
        )}

        <section className="workspace-card" aria-label="File workspace">
          <aside
            className={`file-explorer ${explorerOpen ? 'is-open' : ''} ${mobileExplorerOpen ? 'mobile-open' : ''}`}
            aria-label="File explorer"
          >
            <div className="explorer-heading">
              <h2>Explorer</h2>
              <button
                className="studio-icon-button"
                aria-label="Hide explorer"
                onClick={() => { setExplorerOpen(false); setMobileExplorerOpen(false); }}
              >
                <Icon name="panel" size={17} />
              </button>
            </div>
            <div className="explorer-list">
              <div className="explorer-root"><Icon name="folder" size={17} /><span>Open files</span></div>
              {openTabs.length ? openTabs.map((tab) => (
                <button
                  key={tab.id}
                  className={`explorer-file ${tab.id === activeTabId.value ? 'is-active' : ''}`}
                  onClick={() => activateTab(tab.id)}
                  aria-current={tab.id === activeTabId.value ? 'page' : undefined}
                >
                  <FileIcon name={tab.name} />
                  <span className="truncate">{tab.name}</span>
                  {tab.id === activeTabId.value && <span className="active-file-dot" />}
                </button>
              )) : (
                <p className="explorer-empty">Opened files will appear here.</p>
              )}
            </div>
            <div className="explorer-footer"><Icon name="branch" size={15} /> Local workspace</div>
          </aside>

          <div className="workspace-editor">
            <div className="tab-strip">
              <button
                className={`studio-icon-button explorer-toggle ${explorerOpen ? 'desktop-hidden' : ''}`}
                aria-label="Show explorer"
                aria-expanded={explorerOpen || mobileExplorerOpen}
                onClick={() => {
                  setExplorerOpen(true);
                  setMobileExplorerOpen((visible) => !visible);
                }}
              >
                <Icon name="panel" size={17} />
              </button>
              <div className="open-tabs" role="tablist" aria-label="Open files">
                {openTabs.map((tab) => (
                  <div
                    key={tab.id}
                    className={`open-tab ${tab.id === activeTabId.value ? 'is-active' : ''}`}
                  >
                    <button
                      className="open-tab-name"
                      role="tab"
                      aria-selected={tab.id === activeTabId.value}
                      onClick={() => activateTab(tab.id)}
                    >
                      <FileIcon name={tab.name} />
                      <span className="truncate">{tab.name}</span>
                    </button>
                    <button
                      className="studio-icon-button close-tab-button"
                      onClick={() => closeTab(tab.id)}
                      aria-label={`Close ${tab.name}`}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                ))}
              </div>
              {currentTab && (
                <button className="studio-button studio-button-open-tab" onClick={openLocalFile}>
                  <Icon name="plus" size={16} />
                  <span>Open</span>
                </button>
              )}
            </div>

            <div className="file-toolbar">
              <button
                className="studio-icon-button mobile-explorer-toggle"
                aria-label="Toggle explorer"
                aria-expanded={mobileExplorerOpen}
                onClick={() => { setExplorerOpen(true); setMobileExplorerOpen((visible) => !visible); }}
              >
                <Icon name="panel" size={17} />
              </button>
              <div className="file-breadcrumb">
                {currentTab ? (
                  <>
                    <span className="breadcrumb-muted">{currentTab.engineType || 'file'}</span>
                    <Icon name="right" size={13} />
                    <FileIcon name={currentTab.name} />
                    <span className="breadcrumb-current">{currentTab.name}</span>
                    <span className="file-size">{formatBytes(currentTab.size)}</span>
                  </>
                ) : (
                  <span className="breadcrumb-muted">No file selected</span>
                )}
              </div>
              {currentTab && (
                <div className="file-toolbar-actions">
                  {currentTab.nav && (
                    <>
                      <button className="toolbar-action-button" onClick={currentTab.nav.onPrev}>
                        {currentTab.nav.prevLabel || '◀ Prev'}
                      </button>
                      <button className="toolbar-action-button" onClick={currentTab.nav.onNext}>
                        {currentTab.nav.nextLabel || 'Next ▶'}
                      </button>
                    </>
                  )}
                  {currentTab.actions.map((action, index) => (
                    <button className="toolbar-action-button" key={`${action.label}-${index}`} onClick={action.onClick}>
                      {action.label}
                    </button>
                  ))}
                  <button
                    className="studio-button studio-button-primary present-action-button"
                    onClick={() => presentActiveFile().catch((error) => {
                      console.error('Could not enter Present Mode:', error);
                    })}
                  >
                    Present
                  </button>
                </div>
              )}
            </div>

            <main
              ref={mainRef}
              className={`workspace-stage ${isPresenting.value ? 'is-presenting' : ''}`}
              onTouchStartCapture={handleWorkspaceTouchStart}
              onTouchEndCapture={handleWorkspaceTouchEnd}
              onTouchCancelCapture={() => { workspaceTouchStartRef.current = null; }}
            >
              <div
                className="qtcanvas-wrapper"
                aria-hidden={currentTab?.engineType !== 'office'}
                onPointerDown={(event) => event.currentTarget.querySelector('canvas')?.focus()}
                style={{
                  visibility: currentTab?.engineType === 'office' ? 'visible' : 'hidden',
                  pointerEvents: currentTab?.engineType === 'office' ? 'auto' : 'none',
                  zIndex: currentTab?.engineType === 'office' ? 1 : 0
                }}
              >
                <canvas
                  id="qtcanvas"
                  tabIndex={0}
                  onTouchStart={(event) => event.currentTarget.focus()}
                  onContextMenu={(event) => event.preventDefault()}
                />
              </div>

              <OfficeStartupTimeline />
              <PresentOverlay />

              {isLoading.value && <div className="opening-file-indicator">Opening file…</div>}
              {!openTabs.length && (
                <div className="empty-workspace">
                  <span className="empty-file-icon"><Icon name="file" size={22} /></span>
                  <h2>No file open</h2>
                  <p>Choose a file from Explorer or open one from your device.</p>
                  <button className="studio-button studio-button-primary" onClick={openLocalFile}>
                    <Icon name="upload" size={16} /> Open a file
                  </button>
                </div>
              )}

              {openTabs.map((tab) => {
                const isActive = tab.id === activeTabId.value;
                return (
                  <div
                    key={tab.id}
                    className="tab-viewport"
                    style={{
                      display: isActive ? 'block' : 'none',
                      pointerEvents: tab.engineType === 'office' ? 'none' : undefined
                    }}
                    aria-hidden={!isActive}
                  >
                    {tab.engineType === 'office' && <OfficeEngine tab={tab} isActive={isActive} />}
                    {tab.engineType === 'code' && <CodeEngine tab={tab} />}
                    {tab.engineType === 'media' && <MediaEngine tab={tab} />}
                    {tab.engineType === 'pdf' && <PdfEngine tab={tab} />}
                    {tab.engineType === 'archive' && <ArchiveEngine tab={tab} />}
                    {tab.engineType === 'hex' && <HexEngine tab={tab} />}
                  </div>
                );
              })}
            </main>

            <div className="workspace-statusbar">
              <span className="session-status"><span />{currentTab ? 'Ready' : 'Local session'}</span>
              {currentTab && (
                <div className="file-status-details">
                  <span>{currentTab.adapter?.isNative ? 'Direct save' : 'Download on save'}</span>
                  <span>{currentTab.name.split('.').pop()?.toUpperCase() || 'FILE'}</span>
                </div>
              )}
            </div>
          </div>
        </section>

        <footer className="workspace-footer">
          <span><Icon name="keyboard" size={17} /> Keyboard shortcuts</span>
          <div>
            <span><kbd>Ctrl / ⌘ K</kbd> or <kbd>Ctrl / ⌘ O</kbd> Open local file</span>
            <span><kbd>Ctrl / ⌘ S</kbd> Save active file</span>
          </div>
        </footer>
      </div>

      {searchOpen && (
        <div className="search-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSearchOpen(false);
        }}>
          <section className="search-dialog" role="dialog" aria-modal="true" aria-labelledby="search-title">
            <div className="search-dialog-heading">
              <h2 id="search-title">Find an open file</h2>
              <button className="studio-icon-button" onClick={() => setSearchOpen(false)} aria-label="Close search">
                <Icon name="close" />
              </button>
            </div>
            <label className="search-input-wrap">
              <Icon name="search" size={17} />
              <input
                autoFocus
                value={searchQuery}
                onInput={(event) => setSearchQuery(event.currentTarget.value)}
                placeholder="Search by file name…"
                aria-label="Search open files"
              />
            </label>
            <div className="search-results">
              {matchingTabs.length ? matchingTabs.map((tab) => (
                <button key={tab.id} onClick={() => activateTab(tab.id)}>
                  <FileIcon name={tab.name} />
                  <span className="truncate">{tab.name}</span>
                  <span className="search-result-engine">{tab.engineType}</span>
                </button>
              )) : <p>{openTabs.length ? 'No matching open files.' : 'No files are open yet.'}</p>}
            </div>
            <div className="search-dialog-footer"><kbd>Esc</kbd> to close</div>
          </section>
        </div>
      )}
    </div>
  );
}

function OfficeStartupTimeline() {
  const [status, setStatus] = useState(officeStatus.value);
  useSignalEffect(() => setStatus(officeStatus.value));

  if (status.phase === 'ready') return null;

  const progressPercent = status.phase === 'error'
    ? 100
    : status.step === 1
      ? 35
      : status.step === 2
        ? 75
        : status.step === 3
          ? 100
          : 15;

  return (
    <div className="office-startup-backdrop">
      <aside className="office-startup-card" role={status.phase === 'error' ? 'alert' : 'status'} aria-live="polite">
        <h2>{status.phase === 'error' ? 'Engine failed to start' : 'Loading Javashaad Brain...'}</h2>
        <img
          src={`${import.meta.env.BASE_URL}mascot.png`}
          alt=""
          onError={(event) => { event.currentTarget.style.display = 'none'; }}
          className="office-startup-mascot"
        />
        <div className="office-startup-message">
          <div>{status.message}</div>
          <div className="office-startup-step">
            Step {status.step || 1}/3 · Elapsed: {status.elapsed}s
          </div>
        </div>
        <div className="office-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent}>
          <div
            className={`office-progress-fill ${status.phase === 'error' ? 'is-error' : ''}`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        {status.error && <p className="office-error">{status.error}</p>}
      </aside>
    </div>
  );
}
