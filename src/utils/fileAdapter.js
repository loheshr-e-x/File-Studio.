// src/utils/fileAdapter.js
export async function pickFile() {
  if (typeof window.showOpenFilePicker === 'function') {
    let handles;
    try {
      handles = await window.showOpenFilePicker();
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      if (error?.name !== 'SecurityError' && error?.name !== 'NotAllowedError') {
        console.warn('Native file picker failed; falling back to the browser file input.', error);
      }
    }
    if (!handles) return pickFileFallback();
    const [handle] = handles;
    if (handle) return createFileSystemAdapter(handle);
  }

  return pickFileFallback();
}

export function createFileSystemAdapter(handle) {
  async function ensureReadWritePermission() {
    const options = { mode: 'readwrite' };
    const permission = typeof handle.queryPermission === 'function'
      ? await handle.queryPermission(options)
      : 'prompt';
    if (permission === 'granted') return;

    if (typeof handle.requestPermission !== 'function') {
      throw new DOMException('Read/write permission is unavailable for this file.', 'NotAllowedError');
    }
    const requestedPermission = await handle.requestPermission(options);
    if (requestedPermission !== 'granted') {
      throw new DOMException('Read/write permission was not granted for this file.', 'NotAllowedError');
    }
  }

  return {
    handle,
    name: handle.name,
    isNative: true,
    getFile: async () => {
      await ensureReadWritePermission();
      return handle.getFile();
    },
    save: async (data) => {
      await ensureReadWritePermission();
      const writable = await handle.createWritable();
      try {
        await writable.write(data);
      } finally {
        await writable.close();
      }
    },
    patch: async (editsMap) => {
      await ensureReadWritePermission();
      const writable = await handle.createWritable({ keepExistingData: true });
      try {
        for (const [offset, byteVal] of Object.entries(editsMap)) {
          await writable.seek(Number(offset));
          await writable.write(new Uint8Array([byteVal]));
        }
      } finally {
        await writable.close();
      }
      return true;
    }
  };
}

export function createFileAdapter(file) {
  return {
    name: file.name,
    isNative: false,
    getFile: async () => file,
    save: async (data) => {
      const blob = data instanceof Blob ? data : new Blob([data]);
      await downloadBlob(blob, file.name);
    },
    patch: async () => {
      alert('In-place byte patching is unavailable in this browser.');
      return false;
    }
  };
}

function pickFileFallback() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.style.position = 'fixed';
    input.style.width = '1px';
    input.style.height = '1px';
    input.style.opacity = '0';
    input.style.pointerEvents = 'none';
    let settled = false;
    let focusTimer;

    function finish(callback, value) {
      if (settled) return;
      settled = true;
      window.removeEventListener('focus', onWindowFocus);
      if (focusTimer) window.clearTimeout(focusTimer);
      input.remove();
      callback(value);
    }

    function handleSelection() {
      const file = input.files?.[0];
      if (file) finish(resolve, createFileAdapter(file));
      else finish(reject, new DOMException('File selection cancelled', 'AbortError'));
    }

    function onWindowFocus() {
      focusTimer = window.setTimeout(handleSelection, 500);
    }

    input.onchange = handleSelection;
    input.oncancel = () => finish(reject, new DOMException('File selection cancelled', 'AbortError'));
    window.addEventListener('focus', onWindowFocus);
    document.body.append(input);
    try {
      input.click();
    } catch (error) {
      finish(reject, error);
    }
  });
}

async function downloadBlob(blob, name) {
  const isAppleMobile =
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (
    isAppleMobile &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: name });
        return;
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
      console.warn('Native file sharing failed; falling back to browser download.', error);
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  if (isAppleMobile) {
    anchor.target = '_blank';
    anchor.rel = 'noopener';
  }
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), isAppleMobile ? 60000 : 1000);
}
