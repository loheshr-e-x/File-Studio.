import { useEffect, useRef, useState } from 'preact/hooks';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { setTabActions, setTabNav } from '../store';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export function PdfEngine({ tab }) {
  const canvasRef = useRef(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    let disposed = false;

    async function loadPdf() {
      setError('');
      try {
        const file = await tab.adapter.getFile();
        const data = new Uint8Array(await file.arrayBuffer());
        const loadedDocument = await pdfjsLib.getDocument({ data }).promise;
        if (disposed) {
          await loadedDocument.destroy();
          return;
        }
        setPdfDoc(loadedDocument);
        setNumPages(loadedDocument.numPages);
        setPageNum(1);
      } catch (loadError) {
        if (!disposed) setError(`Could not open PDF: ${loadError.message}`);
      }
    }

    loadPdf();
    return () => {
      disposed = true;
    };
  }, [tab.adapter]);

  useEffect(() => () => {
    pdfDoc?.destroy();
  }, [pdfDoc]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let renderTask;
    let disposed = false;

    async function renderPage() {
      try {
        const page = await pdfDoc.getPage(pageNum);
        if (disposed || !canvasRef.current) return;
        const viewport = page.getViewport({ scale: 1.4 });
        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        const outputScale = window.devicePixelRatio || 1;

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        renderTask = page.render({
          canvasContext: context,
          viewport,
          transform: outputScale === 1 ? null : [outputScale, 0, 0, outputScale, 0, 0]
        });
        await renderTask.promise;
      } catch (renderError) {
        if (!disposed && renderError.name !== 'RenderingCancelledException') {
          setError(`Could not render PDF page: ${renderError.message}`);
        }
      }
    }

    renderPage();
    return () => {
      disposed = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNum]);

  useEffect(() => {
    if (!pdfDoc) {
      setTabActions(tab.id, []);
      setTabNav(tab.id, null);
      return;
    }

    setTabActions(tab.id, [
      { label: `Page ${pageNum} / ${numPages}`, onClick: () => {} },
      { label: '↻ Rotate Page', onClick: rotateCurrentPage },
      { label: 'Delete Page', onClick: deleteCurrentPage },
      { label: 'Stamp Text', onClick: stampText }
    ]);
    setTabNav(tab.id, {
      prevLabel: '◀ Prev Page',
      nextLabel: 'Next Page ▶',
      onPrev: () => setPageNum((page) => Math.max(1, page - 1)),
      onNext: () => setPageNum((page) => Math.min(numPages, page + 1))
    });
    return () => {
      setTabActions(tab.id, []);
      setTabNav(tab.id, null);
    };
  }, [pdfDoc, pageNum, numPages, tab.id]);

  async function savePdfEdit(editDocument, nextPage = pageNum) {
    try {
      const bytes = await editDocument.save();
      await tab.adapter.save(bytes);
      const updatedPdf = await pdfjsLib.getDocument({ data: bytes }).promise;
      setPdfDoc(updatedPdf);
      setNumPages(updatedPdf.numPages);
      setPageNum(Math.min(nextPage, updatedPdf.numPages));
      setError('');
    } catch (saveError) {
      setError(`Could not save PDF changes: ${saveError.message}`);
    }
  }

  async function loadEditablePdf() {
    const file = await tab.adapter.getFile();
    return PDFDocument.load(await file.arrayBuffer());
  }

  async function rotateCurrentPage() {
    try {
      const document = await loadEditablePdf();
      const page = document.getPage(pageNum - 1);
      page.setRotation(degrees((page.getRotation().angle + 90) % 360));
      await savePdfEdit(document);
    } catch (editError) {
      setError(`Could not rotate page: ${editError.message}`);
    }
  }

  async function deleteCurrentPage() {
    if (numPages <= 1) {
      setError('A PDF must contain at least one page.');
      return;
    }
    try {
      const document = await loadEditablePdf();
      document.removePage(pageNum - 1);
      await savePdfEdit(document, Math.min(pageNum, numPages - 1));
    } catch (editError) {
      setError(`Could not delete page: ${editError.message}`);
    }
  }

  async function stampText() {
    const text = window.prompt('Text to stamp on this page:');
    if (!text) return;
    try {
      const document = await loadEditablePdf();
      const page = document.getPage(pageNum - 1);
      const font = await document.embedFont(StandardFonts.Helvetica);
      page.drawText(text, {
        x: 36,
        y: 36,
        size: 12,
        font,
        color: rgb(0, 0, 0)
      });
      await savePdfEdit(document);
    } catch (editError) {
      setError(`Could not stamp text: ${editError.message}`);
    }
  }

  return (
    <div style={{ height: '100%', overflow: 'auto', background: '#2a2a2a', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '1rem', boxSizing: 'border-box' }}>
      {error && <div role="alert" style={{ color: '#ffb4a9', marginBottom: '0.75rem' }}>{error}</div>}
      {pdfDoc && <div style={{ color: '#eee', marginBottom: '0.75rem' }}>Page {pageNum} of {numPages}</div>}
      <canvas ref={canvasRef} style={{ maxWidth: '100%', height: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }} />
    </div>
  );
}