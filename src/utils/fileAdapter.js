// src/utils/fileAdapter.js
export async function pickFile() {
  if ('showOpenFilePicker' in window) {
    let handles;
    try {
      handles = await window.showOpenFilePicker();
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      if (error?.name !== 'SecurityError' && error?.name !== 'NotAllowedError') throw error;
    }
    if (!handles) return pickFileFallback();
    const [handle] = handles;
    if (handle) return createFileSystemAdapter(handle);
  }

  return pickFileFallback();
}

export function createFileSystemAdapter(handle) {
  return {
    name: handle.name,
    isNative: true,
    getFile: () => handle.getFile(),
    save: async (data) => {
      const writable = await handle.createWritable();
      try {
        await writable.write(data);
      } finally {
        await writable.close();
      }
    },
    patch: async (editsMap) => {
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
      downloadBlob(blob, file.name);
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
    input.onchange = () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return reject(new Error('No file selected'));
      resolve(createFileAdapter(file));
    };
    input.oncancel = () => {
      input.remove();
      reject(new DOMException('File selection cancelled', 'AbortError'));
    };
    input.click();
  });
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
