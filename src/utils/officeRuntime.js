import { signal } from '@preact/signals';

export const officeStatus = signal({
  phase: 'idle',
  step: 0,
  message: 'Preparing to start the Office engine',
  elapsed: 0,
  error: ''
});

let helper;
let runtimePromise;
let runtimeReady = false;
let startedAt = 0;
let elapsedTimer;
const messageListeners = new Set();
const pendingMessages = [];

export function startOfficeRuntime() {
  if (runtimePromise) return runtimePromise;

  startedAt = Date.now();
  setOfficeStatus('loading', 1, 'Loading Javashaad Brain & Assembly runtime');
  elapsedTimer = window.setInterval(() => {
    officeStatus.value = {
      ...officeStatus.value,
      elapsed: Math.floor((Date.now() - startedAt) / 1000)
    };
  }, 1000);

  runtimePromise = initializeOfficeRuntime();
  return runtimePromise;
}

async function initializeOfficeRuntime() {
  const originalWindowFetch = window.fetch;
  const originalFetch = originalWindowFetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (!url.includes('zetaoffice.net')) {
      return originalFetch(input, init);
    }

    let lastError;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        return await originalFetch(input, { ...init, cache: 'reload' });
      } catch (error) {
        lastError = error;
        setOfficeStatus(
          'loading',
          1,
          `Downloading Office runtime (retry ${attempt}/3)...`
        );
        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
      }
    }
    throw lastError;
  };

  try {
    const helperUrl = new URL(`${import.meta.env.BASE_URL}zetajs/zetaHelper.js`, window.location.href);
    const { ZetaHelperMain } = await import(/* @vite-ignore */ helperUrl.href);

    return await new Promise((resolve, reject) => {
      let settled = false;
      const timeout = window.setTimeout(() => {
        fail(new Error('Javashaad Brain initialization timed out. Check your connection and reload the page.'));
      }, 180000);

      function finish() {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        window.clearInterval(elapsedTimer);
        window.fetch = originalWindowFetch;
        runtimeReady = true;
        setOfficeStatus('ready', 3, 'Office engine is ready');
        while (pendingMessages.length) helper.thrPort.postMessage(pendingMessages.shift());
        resolve(helper);
      }

      function fail(error) {
        if (settled) return;
        settled = true;
        runtimePromise = null;
        window.clearTimeout(timeout);
        window.clearInterval(elapsedTimer);
        window.fetch = originalWindowFetch;
        setOfficeStatus('error', 0, 'Office engine could not start', error.message);
        reject(error);
      }

      try {
        helper = new ZetaHelperMain(
          new URL('../workers/office.workers.js', import.meta.url).href,
          {
            threadJsType: 'module',
            qtCanvas: document.getElementById('qtcanvas')
          }
        );
        helper.start(() => {
          setOfficeStatus('starting', 2, 'Starting the LibreOffice worker');
          helper.thrPort.onmessage = (event) => {
            const message = event.data;
            if (message.cmd === 'office_ready') finish();
            if (message.cmd === 'office_error' && !runtimeReady) {
              fail(new Error(message.error || 'The Office worker failed to initialize.'));
            }
            for (const listener of messageListeners) listener(message);
          };
        });
      } catch (error) {
        fail(error);
      }
    });
  } catch (error) {
    window.fetch = originalWindowFetch;
    runtimePromise = null;
    if (officeStatus.value.phase !== 'error') {
      setOfficeStatus('error', 0, 'Office engine could not start', error.message);
    }
    window.clearInterval(elapsedTimer);
    throw error;
  }
}

export function subscribeOfficeMessages(listener) {
  messageListeners.add(listener);
  return () => messageListeners.delete(listener);
}

export function sendOfficeMessage(message) {
  if (runtimeReady) {
    helper.thrPort.postMessage(message);
  } else {
    pendingMessages.push(message);
  }
}

export function isOfficeRuntimeReady() {
  return runtimeReady;
}

function setOfficeStatus(phase, step, message, error = '') {
  officeStatus.value = {
    phase,
    step,
    message,
    elapsed: Math.floor((Date.now() - startedAt) / 1000),
    error
  };
}
