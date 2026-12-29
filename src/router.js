import { addTab, isLoading } from './store';
import { createFileAdapter, createFileSystemAdapter, pickFile } from './utils/fileAdapter';

export async function openLocalFile() {
  try {
    const handle = await pickFile();
    await processAdapter(handle);
  } 
  catch (err) {
    if (err?.name !== 'AbortError') console.error('File open failed:', err);
  } 
}

export async function handleDroppedItem(item) {
  try {
    let adapter;
    if (typeof item.getAsFileSystemHandle === 'function') {
      try {
        const handle = await item.getAsFileSystemHandle();
        if (handle?.kind === 'file') adapter = createFileSystemAdapter(handle);
      } catch {
        adapter = null;
      }
    }

    if (!adapter) {
      const file = item.getAsFile();
      if (file) adapter = createFileAdapter(file);
    }

    if (adapter) await processAdapter(adapter);
  } catch (error) {
    console.error('Dropped file could not be opened:', error);
  }
}

export async function processAdapter(adapter) {
  isLoading.value = true;
  try {
    const file = await adapter.getFile();
    const header = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    const zipSignature = header[0] === 0x50 && header[1] === 0x4b;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const archiveExtensions = ['zip', 'jar', 'epub', 'apk'];
    const officeExtensions = ['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'doc', 'xls', 'ppt'];
    const mediaExtensions = ['mp4', 'webm', 'mkv', 'mp3', 'wav', 'ogg', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'];
    const codeExtensions = ['js', 'jsx', 'ts', 'tsx', 'json', 'md', 'txt', 'csv', 'html', 'css', 'py', 'log'];

    let nextEngine = 'hex';
    if (ext === 'pdf') {
      nextEngine = 'pdf';
    } else if (archiveExtensions.includes(ext)) {
      nextEngine = 'archive';
    } else if (officeExtensions.includes(ext)) {
      nextEngine = 'office';
    } else if (zipSignature) {
      nextEngine = 'archive';
    } else if (mediaExtensions.includes(ext)) {
      nextEngine = 'media';
    } else if (codeExtensions.includes(ext)) {
      nextEngine = 'code';
    }

    addTab({
      name: file.name,
      size: file.size,
      adapter,
      engineType: nextEngine
    });
  } finally {
    isLoading.value = false;
  }
}
