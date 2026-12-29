import { signal, computed } from '@preact/signals';

export const tabs = signal([]);
export const activeTabId = signal(null);
export const isLoading = signal(false);
export const isPresenting = signal(false);

export const activeTab = computed(() =>
  tabs.value.find((tab) => tab.id === activeTabId.value) || null
);

export function addTab(tabData) {
  const id = crypto.randomUUID();
  const tab = { id, actions: [], ...tabData };
  tabs.value = [...tabs.value, tab];
  activeTabId.value = id;
  return id;
}

export function closeTab(id) {
  const remaining = tabs.value.filter((tab) => tab.id !== id);
  tabs.value = remaining;
  if (activeTabId.value === id) {
    activeTabId.value = remaining.length ? remaining[remaining.length - 1].id : null;
  }
}

export async function togglePresentMode(mainElement) {
  if (!isPresenting.value) {
    isPresenting.value = true;
    if (typeof mainElement?.requestFullscreen === 'function' && !document.fullscreenElement) {
      try {
        await mainElement.requestFullscreen();
      } catch (error) {
        console.warn('Native fullscreen is unavailable; using viewport presentation mode.', error);
      }
    }
    return;
  }

  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    }
  } catch (error) {
    console.warn('Could not exit native fullscreen; leaving presentation mode.', error);
    return;
  }
  isPresenting.value = false;
}

export function setTabActions(tabId, actions) {
  tabs.value = tabs.value.map((tab) => (tab.id === tabId ? { ...tab, actions } : tab));
}

export function setTabNav(tabId, nav) {
  tabs.value = tabs.value.map((tab) => (tab.id === tabId ? { ...tab, nav } : tab));
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${units[i]}`;
}
