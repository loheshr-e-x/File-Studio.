import { useEffect, useState } from 'preact/hooks';
import JSZip from 'jszip';
import { setTabActions } from '../store';

export function ArchiveEngine({ tab }) {
  const [entries, setEntries] = useState([]);
  const [zipInstance, setZipInstance] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let disposed = false;

    async function readArchive() {
      setError('');
      try {
        const file = await tab.adapter.getFile();
        const zip = await JSZip.loadAsync(await file.arrayBuffer());
        if (disposed) return;
        setZipInstance(zip);
        setEntries(Object.entries(zip.files).map(([name, entry]) => ({ name, entry })));
      } catch (loadError) {
        if (!disposed) setError(`Could not read archive: ${loadError.message}`);
      }
    }

    setZipInstance(null);
    setEntries([]);
    readArchive();
    return () => {
      disposed = true;
    };
  }, [tab.adapter]);

  useEffect(() => {
    if (!zipInstance) {
      setTabActions(tab.id, []);
      return;
    }

    setTabActions(tab.id, [{ label: '+ Add File to Archive', onClick: addFileToArchive }]);
    return () => {
      setTabActions(tab.id, []);
    };
  }, [zipInstance, tab.id]);

  async function extractEntry(entry, name) {
    try {
      const blob = await entry.async('blob');
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = name.split('/').filter(Boolean).pop() || 'archive-entry';
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (extractError) {
      setError(`Could not extract file: ${extractError.message}`);
    }
  }

  async function addFileToArchive() {
    if (!zipInstance) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.onchange = async () => {
      const newFile = input.files?.[0];
      input.remove();
      if (!newFile) return;

      try {
        zipInstance.file(newFile.name, newFile);
        const updatedBlob = await zipInstance.generateAsync({ type: 'blob' });
        await tab.adapter.save(updatedBlob);
        setEntries(Object.entries(zipInstance.files).map(([name, entry]) => ({ name, entry })));
        alert(`Added ${newFile.name} and saved the archive.`);
      } catch (saveError) {
        setError(`Could not update archive: ${saveError.message}`);
      }
    };
    input.oncancel = () => input.remove();
    input.click();
  }

  return (
    <div style={{ padding: '1rem', height: '100%', overflowY: 'auto', background: '#181818', color: '#eee', boxSizing: 'border-box' }}>
      <h2>Archive Contents ({entries.length} items)</h2>
      {error && <p role="alert" style={{ color: '#ffb4a9' }}>{error}</p>}
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {entries.map(({ name, entry }) => (
          <li key={name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', padding: '0.5rem 0', borderBottom: '1px solid #333' }}>
            <span style={{ overflowWrap: 'anywhere' }}>{entry.dir ? 'Folder' : 'File'}: {name}</span>
            {!entry.dir && <button onClick={() => extractEntry(entry, name)}>Extract</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}