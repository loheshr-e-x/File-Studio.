import { useEffect, useRef, useState } from 'preact/hooks';
import { activeTab, isPresenting, togglePresentMode } from '../store';

const COLORS = ['#ff3b30', '#ffcc00', '#34c759', '#007aff', '#ffffff'];
const SIZES = [
  { label: 'S', value: 2 },
  { label: 'M', value: 6 },
  { label: 'L', value: 14 },
  { label: 'XL', value: 28 }
];
const TOOLS = [
  { id: 'cursor', label: 'Interact' },
  { id: 'pen', label: 'Pen' },
  { id: 'highlighter', label: 'Highlight' },
  { id: 'eraser', label: 'Eraser' }
];

export function PresentOverlay() {
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState(COLORS[0]);
  const [strokeSize, setStrokeSize] = useState(SIZES[1].value);

  useEffect(() => {
    if (!isPresenting.value) return;

    function syncSize() {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const previous = document.createElement('canvas');
      previous.width = canvas.width;
      previous.height = canvas.height;
      previous.getContext('2d')?.drawImage(canvas, 0, 0);

      const dpr = window.devicePixelRatio || 1;
      const bounds = canvas.getBoundingClientRect();
      canvas.width = Math.floor(bounds.width * dpr);
      canvas.height = Math.floor(bounds.height * dpr);
      canvas.getContext('2d')?.drawImage(
        previous,
        0,
        0,
        previous.width,
        previous.height,
        0,
        0,
        canvas.width,
        canvas.height
      );
    }

    function onFullscreenChange() {
      if (!document.fullscreenElement && isPresenting.value) {
        isPresenting.value = false;
      }
    }

    syncSize();
    window.addEventListener('resize', syncSize);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('resize', syncSize);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [isPresenting.value]);

  useEffect(() => {
    if (!isPresenting.value || tool !== 'cursor') return;
    const viewport = canvasRef.current?.closest('.workspace-stage');
    if (!viewport) return;
    let touchStart = null;

    function onTouchStart(event) {
      const target = event.target;
      if (
        event.touches.length !== 1 ||
        (target instanceof Element && target.closest('.present-dock'))
      ) {
        touchStart = null;
        return;
      }
      touchStart = {
        x: event.touches[0].clientX,
        y: event.touches[0].clientY
      };
    }

    function onTouchEnd(event) {
      if (!touchStart || event.changedTouches.length !== 1) {
        touchStart = null;
        return;
      }
      const deltaX = event.changedTouches[0].clientX - touchStart.x;
      const deltaY = event.changedTouches[0].clientY - touchStart.y;
      touchStart = null;
      if (Math.abs(deltaX) <= 60 || Math.abs(deltaX) <= Math.abs(deltaY) * 1.5) return;

      const navigation = activeTab.value?.nav;
      if (deltaX < 0) navigation?.onNext?.();
      else navigation?.onPrev?.();
    }

    function onTouchCancel() {
      touchStart = null;
    }

    viewport.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    viewport.addEventListener('touchend', onTouchEnd, { passive: true, capture: true });
    viewport.addEventListener('touchcancel', onTouchCancel, { passive: true, capture: true });
    return () => {
      viewport.removeEventListener('touchstart', onTouchStart, true);
      viewport.removeEventListener('touchend', onTouchEnd, true);
      viewport.removeEventListener('touchcancel', onTouchCancel, true);
    };
  }, [tool, isPresenting.value]);

  if (!isPresenting.value) return null;

  const nav = activeTab.value?.nav;

  function getCoords(event) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height)
    };
  }

  function handlePointerDown(event) {
    if (tool === 'cursor') return;
    isDrawingRef.current = true;
    lastPosRef.current = getCoords(event);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event) {
    if (!isDrawingRef.current || tool === 'cursor') return;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    const position = getCoords(event);

    context.save();
    context.lineCap = tool === 'highlighter' ? 'square' : 'round';
    context.lineJoin = 'round';

    if (tool === 'eraser') {
      context.globalCompositeOperation = 'destination-out';
      context.lineWidth = strokeSize * 2;
      context.strokeStyle = '#000';
    } else {
      context.globalCompositeOperation = 'source-over';
      context.globalAlpha = tool === 'highlighter' ? 0.35 : 1;
      context.lineWidth = tool === 'highlighter' ? strokeSize * 2.2 : strokeSize;
      context.strokeStyle = color;
    }

    context.beginPath();
    context.moveTo(lastPosRef.current.x, lastPosRef.current.y);
    context.lineTo(position.x, position.y);
    context.stroke();
    context.restore();
    lastPosRef.current = position;
  }

  function handlePointerUp(event) {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  }

  function saveAnnotations() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        console.error('Could not export the annotation canvas.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'annotations.png';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        className="present-annotation-canvas"
        aria-label="Presentation annotation layer"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ pointerEvents: tool === 'cursor' ? 'none' : 'auto', cursor: tool === 'cursor' ? 'default' : 'crosshair' }}
      />
      <div
        className="present-dock"
        role="toolbar"
        aria-label="Presentation annotation tools"
      >
        {TOOLS.map((item) => (
          <button
            key={item.id}
            onClick={() => setTool(item.id)}
            aria-pressed={tool === item.id}
            className={`present-tool-button ${tool === item.id ? 'is-selected' : ''}`}
          >
            {item.label}
          </button>
        ))}
        {nav && (
          <div className="present-nav-group">
            <button
              onClick={nav.onPrev}
              className="present-nav-button"
            >
              {nav.prevLabel || '◀ Prev'}
            </button>
            <button
              onClick={nav.onNext}
              className="present-nav-button"
            >
              {nav.nextLabel || 'Next ▶'}
            </button>
          </div>
        )}
        <span aria-hidden="true" className="present-divider" />
        {COLORS.map((item) => (
          <button
            key={item}
            onClick={() => {
              setColor(item);
              if (tool === 'cursor' || tool === 'eraser') setTool('pen');
            }}
            aria-label={`Color ${item}`}
            aria-pressed={color === item}
            className={`present-color-button ${color === item ? 'is-selected' : ''}`}
            style={{ '--present-color': item }}
          />
        ))}
        <span aria-hidden="true" className="present-divider" />
        {SIZES.map((item) => (
          <button
            key={item.label}
            onClick={() => setStrokeSize(item.value)}
            aria-pressed={strokeSize === item.value}
            className={`present-size-button ${strokeSize === item.value ? 'is-selected' : ''}`}
          >
            {item.label}
          </button>
        ))}
        <button className="present-clear-button" onClick={clearCanvas}>
          Clear
        </button>
        <button className="present-save-button" onClick={saveAnnotations}>
          Save PNG
        </button>
        <button
          onClick={() => togglePresentMode().catch((error) => {
            console.error('Could not exit Present Mode:', error);
          })}
          className="present-exit-button"
        >
          Exit Present
        </button>
      </div>
    </>
  );
}
