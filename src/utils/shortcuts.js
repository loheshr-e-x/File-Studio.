import { activeTab, activeTabId, closeTab, isPresenting } from '../store';
import { openLocalFile } from '../router';

export function registerGlobalShortcuts() {
  window.addEventListener('keydown', (event) => {
    if (isPresenting.value && activeTab.value?.nav) {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        activeTab.value.nav.onPrev?.();
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        activeTab.value.nav.onNext?.();
        return;
      }
    }

    const isMod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();

    if (isMod && (key === 'k' || key === 'o')) {
      event.preventDefault();
      openLocalFile();
      return;
    }

    if (isMod && key === 's') {
      event.preventDefault();
      const tab = activeTab.value;
      const saveAction = tab?.actions.find((action) => /save|patch|export/i.test(action.label));
      saveAction?.onClick();
      return;
    }

    const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
      navigator.standalone === true;
    const shouldCloseTab = key === 'w' && (
      event.altKey ||
      (isMod && event.shiftKey) ||
      (isStandalone && isMod && !event.shiftKey)
    );

    if (shouldCloseTab && activeTabId.value) {
      event.preventDefault();
      closeTab(activeTabId.value);
    }
  });
}