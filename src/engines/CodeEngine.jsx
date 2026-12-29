// src/engines/CodeEngine.jsx
import { useEffect, useRef, useState } from 'preact/hooks';
import { setTabActions, setTabNav } from '../store';
import '../utils/monacoWorkers';

const SIZE_THRESHOLD = 15 * 1024 * 1024; // 15 MB
const CHUNK_SIZE = 64 * 1024; // 64 KB per page for massive files

export function CodeEngine({ tab }) {
  const editorContainerRef = useRef(null);
  const monacoEditorRef = useRef(null);
  const isMassive = tab.size > SIZE_THRESHOLD;

  // State for massive chunked text mode
  const [byteOffset, setByteOffset] = useState(0);
  const [chunkText, setChunkText] = useState('');

  useEffect(() => {
    let disposed = false;

    async function init() {
      const file = await tab.adapter.getFile();

      if (!isMassive) {
        // 1. Standard Mode: Lazy-load Monaco Editor
        const monaco = await import('monaco-editor');
        if (disposed || !editorContainerRef.current) return;

        const text = await file.text();
        monacoEditorRef.current = monaco.editor.create(editorContainerRef.current, {
          value: text,
          language: detectLanguage(tab.name),
          theme: 'vs-dark',
          automaticLayout: true,
          minimap: { enabled: true }
        });

        setTabActions(tab.id, [
          {
            label: tab.adapter.isNative ? 'Save to Disk' : 'Download File',
            onClick: async () => {
              const updatedText = monacoEditorRef.current.getValue();
              await tab.adapter.save(updatedText);
              alert('File saved!');
            }
          }
        ]);
        setTabNav(tab.id, {
          prevLabel: '◀ Page Up',
          nextLabel: 'Page Down ▶',
          onPrev: () => monacoEditorRef.current?.trigger('toolbar', 'cursorPageUp', null),
          onNext: () => monacoEditorRef.current?.trigger('toolbar', 'cursorPageDown', null)
        });
      } else {
        // 2. Massive File Mode: Stream 64KB slices without loading into RAM
        setTabActions(tab.id, []);
        setTabNav(tab.id, {
          prevLabel: '◀ Prev 64KB',
          nextLabel: 'Next 64KB ▶',
          onPrev: () => setByteOffset((offset) => Math.max(0, offset - CHUNK_SIZE)),
          onNext: () => setByteOffset((offset) => (offset + CHUNK_SIZE < tab.size ? offset + CHUNK_SIZE : offset))
        });
      }
    }

    init();

    return () => {
      disposed = true;
      if (monacoEditorRef.current) {
        monacoEditorRef.current.getModel()?.dispose();
        monacoEditorRef.current.dispose();
        monacoEditorRef.current = null;
      }
      setTabActions(tab.id, []);
      setTabNav(tab.id, null);
    };
  }, [tab.id, tab.adapter, tab.name, tab.size, isMassive]);

  // Read slice whenever byteOffset changes in Massive File Mode
  useEffect(() => {
    if (!isMassive || !tab.adapter) return;
    (async () => {
      const file = await tab.adapter.getFile();
      const slice = file.slice(byteOffset, byteOffset + CHUNK_SIZE);
      setChunkText(await slice.text());
    })();
  }, [byteOffset, isMassive, tab.adapter]);

  if (isMassive) {
    return (
      <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: '#1e1e1e', color: '#d4d4d4' }}>
        <div style={{ padding: '0.5rem 1rem', background: '#252526', fontSize: '0.85rem' }}>
          Large File Mode (&gt;15MB) — Viewing bytes {byteOffset.toLocaleString()} to {Math.min(byteOffset + CHUNK_SIZE, tab.size).toLocaleString()}
        </div>
        <pre style={{ flex: 1, margin: 0, padding: '1rem', overflow: 'auto', fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}>
          {chunkText}
        </pre>
      </div>
    );
  }

  return <div ref={editorContainerRef} style={{ width: '100%', height: '100%' }} />;
}

function detectLanguage(name) {
  const ext = name.split('.').pop().toLowerCase();
  const map = { js: 'javascript', jsx: 'javascript', ts: 'typescript', py: 'python', json: 'json', html: 'html', css: 'css', md: 'markdown' };
  return map[ext] || 'plaintext';
}
