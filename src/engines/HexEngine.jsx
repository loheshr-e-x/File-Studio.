import { useState, useEffect } from 'preact/hooks';
import { setTabActions, setTabNav } from '../store';

const BYTES_PER_PAGE = 512; // 32 rows x 16 bytes

export function HexEngine({ tab }) {
  const [offset, setOffset] = useState(0);
  const [chunk, setChunk] = useState(new Uint8Array(0));
  const [edits, setEdits] = useState({}); // Map of { absoluteByteOffset: newByteValue }

  // Load only the visible 512-byte window
  useEffect(() => {
    async function readChunk() {
      if (!tab.adapter) return;
      const file = await tab.adapter.getFile();
      const slice = file.slice(offset, offset + BYTES_PER_PAGE);
      const buffer = await slice.arrayBuffer();
      setChunk(new Uint8Array(buffer));
    }
    readChunk();
  }, [offset, tab.adapter]);

  // Register contextual navigation & patch-save buttons
  useEffect(() => {
    setTabActions(tab.id, [
      { label: 'Patch Changes to Disk', onClick: patchDisk }
    ]);
    setTabNav(tab.id, {
      prevLabel: '◀ Prev 512B',
      nextLabel: 'Next 512B ▶',
      onPrev: () => setOffset((offset) => Math.max(0, offset - BYTES_PER_PAGE)),
      onNext: () => setOffset((offset) => (offset + BYTES_PER_PAGE < tab.size ? offset + BYTES_PER_PAGE : offset))
    });
    return () => {
      setTabActions(tab.id, []);
      setTabNav(tab.id, null);
    };
  }, [edits, tab.id, tab.size]);

  async function patchDisk() {
    const entries = Object.entries(edits);
    if (!entries.length) return;
    
    const patched = await tab.adapter.patch(edits);
    if (!patched) return;
    setEdits({});
    alert(`Patched ${entries.length} byte(s) directly on disk!`);
  }

  function handleByteEdit(index, hexStr) {
    const parsed = parseInt(hexStr, 16);
    if (!isNaN(parsed) && parsed >= 0 && parsed <= 255) {
      setEdits(prev => ({ ...prev, [offset + index]: parsed }));
    }
  }

  // Group into rows of 16 bytes
  const rows = [];
  for (let i = 0; i < chunk.length; i += 16) {
    rows.push(chunk.slice(i, i + 16));
  }

  return (
    <div style={{ padding: '1rem', fontFamily: 'monospace', overflowY: 'auto', height: '100%', background: '#111', color: '#eee' }}>
      <div style={{ marginBottom: '0.5rem', color: '#888' }}>
        Viewing bytes {offset.toLocaleString()} – {(offset + chunk.length).toLocaleString()} of {tab.size.toLocaleString()}
      </div>
      {rows.map((row, rIdx) => {
        const rowOffset = offset + rIdx * 16;
        return (
          <div key={rowOffset} style={{ display: 'flex', gap: '1.5rem', marginBottom: '4px' }}>
            <span style={{ color: '#569cd6' }}>{rowOffset.toString(16).padStart(8, '0')}</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              {Array.from(row).map((byte, bIdx) => {
                const absPos = rowOffset + bIdx;
                const val = edits[absPos] !== undefined ? edits[absPos] : byte;
                return (
                  <input
                    key={bIdx}
                    maxLength={2}
                    value={val.toString(16).padStart(2, '0')}
                    onChange={(e) => handleByteEdit(rIdx * 16 + bIdx, e.target.value)}
                    style={{
                      width: '24px',
                      background: edits[absPos] !== undefined ? '#5a1e1e' : '#222',
                      color: '#ce9178',
                      border: 'none',
                      textAlign: 'center',
                      fontFamily: 'monospace'
                    }}
                  />
                );
              })}
            </div>
            <span style={{ color: '#6a9955' }}>
              {Array.from(row).map(b => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.')).join('')}
            </span>
          </div>
        );
      })}
    </div>
  );
}
