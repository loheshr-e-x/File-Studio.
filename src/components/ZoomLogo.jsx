import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';

const LOGO_SIZE = 36;
const PORTAL_THRESHOLD = 6;
const MAX_ZOOM = 10;
const MAX_Z_INDEX = 2147483647;
const LONG_PRESS_DELAY = 650;
const DOUBLE_TAP_DELAY = 320;
const TOUCH_MOVE_TOLERANCE = 12;

export function ZoomLogo() {
  const [zoom, setZoom] = useState(1);
  const [portalOpen, setPortalOpen] = useState(false);
  const [videoNeedsTap, setVideoNeedsTap] = useState(false);
  const [videoPlaybackError, setVideoPlaybackError] = useState('');
  const logoRef = useRef(null);
  const videoRef = useRef(null);
  const zoomRef = useRef(1);
  const originRef = useRef({ left: 0, top: 0 });
  const pinchDistanceRef = useRef(null);
  const longPressTimerRef = useRef(null);
  const lastTapTimeRef = useRef(0);
  const touchStartRef = useRef(null);

  const closePortal = useCallback(() => {
    videoRef.current?.pause();
    zoomRef.current = 1;
    setZoom(1);
    setPortalOpen(false);
    setVideoNeedsTap(false);
    setVideoPlaybackError('');
    pinchDistanceRef.current = null;
    touchStartRef.current = null;
    lastTapTimeRef.current = 0;
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!portalOpen) return;

    function onKeyDown(event) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closePortal();
    }

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [portalOpen, closePortal]);

  useEffect(() => {
    if (!portalOpen) return;
    const video = videoRef.current;
    if (!video) return;
    let active = true;

    function showPlaybackFallback(error) {
      if (!active) return;
      setVideoNeedsTap(true);
      if (error?.name !== 'NotAllowedError') {
        setVideoPlaybackError('Video playback could not start. Tap to try again.');
        console.error('Easter egg video autoplay failed:', error);
      }
    }

    try {
      video.play()?.catch(showPlaybackFallback);
    } catch (error) {
      showPlaybackFallback(error);
    }
    return () => {
      active = false;
    };
  }, [portalOpen]);

  useEffect(() => {
    if (zoom <= 1 || portalOpen) return;

    function resetIfPointerLeaves(event) {
      const anchor = logoRef.current?.parentElement;
      const rect = anchor?.getBoundingClientRect();
      if (!rect) return;
      const isInsideAnchor =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (!isInsideAnchor) resetZoomOnLeave();
    }

    window.addEventListener('pointermove', resetIfPointerLeaves);
    return () => window.removeEventListener('pointermove', resetIfPointerLeaves);
  }, [zoom, portalOpen]);

  function clearLongPressTimer() {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }

  function openPortalFromTouch() {
    clearLongPressTimer();
    recordLogoPosition();
    lastTapTimeRef.current = 0;
    zoomRef.current = PORTAL_THRESHOLD;
    setZoom(PORTAL_THRESHOLD);
    setPortalOpen(true);
  }

  function recordLogoPosition() {
    const rect = logoRef.current?.getBoundingClientRect();
    if (rect) originRef.current = { left: rect.left, top: rect.top };
  }

  function handleTouchStart(event) {
    if (portalOpen) return;
    if (event.touches.length === 2) {
      event.preventDefault();
      clearLongPressTimer();
      const [first, second] = event.touches;
      pinchDistanceRef.current = Math.hypot(
        second.clientX - first.clientX,
        second.clientY - first.clientY
      );
      touchStartRef.current = { moved: true };
      if (zoomRef.current === 1) recordLogoPosition();
      return;
    }
    if (event.touches.length !== 1) return;

    const touch = event.touches[0];
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
      moved: false
    };
    longPressTimerRef.current = window.setTimeout(() => {
      if (!touchStartRef.current?.moved) openPortalFromTouch();
    }, LONG_PRESS_DELAY);
  }

  function handleTouchMove(event) {
    if (event.touches.length === 2) {
      event.preventDefault();
      clearLongPressTimer();
      const [first, second] = event.touches;
      const distance = Math.hypot(
        second.clientX - first.clientX,
        second.clientY - first.clientY
      );
      const previousDistance = pinchDistanceRef.current;
      pinchDistanceRef.current = distance;
      if (!previousDistance) return;

      const nextZoom = Math.max(
        1,
        Math.min(MAX_ZOOM, zoomRef.current * (distance / previousDistance))
      );
      zoomRef.current = nextZoom;
      setZoom(nextZoom);
      if (nextZoom >= PORTAL_THRESHOLD) setPortalOpen(true);
      return;
    }

    if (event.touches.length === 1 && touchStartRef.current && !touchStartRef.current.moved) {
      const touch = event.touches[0];
      const moved = Math.hypot(
        touch.clientX - touchStartRef.current.x,
        touch.clientY - touchStartRef.current.y
      );
      if (moved > TOUCH_MOVE_TOLERANCE) {
        touchStartRef.current.moved = true;
        clearLongPressTimer();
      }
    }
  }

  function handleTouchEnd(event) {
    clearLongPressTimer();
    pinchDistanceRef.current = null;
    if (event.touches.length || event.changedTouches.length !== 1) return;

    const touchStart = touchStartRef.current;
    touchStartRef.current = null;
    if (!touchStart || touchStart.moved || Date.now() - touchStart.time >= LONG_PRESS_DELAY) return;

    const now = Date.now();
    if (lastTapTimeRef.current && now - lastTapTimeRef.current <= DOUBLE_TAP_DELAY) {
      lastTapTimeRef.current = 0;
      openPortalFromTouch();
      return;
    }
    lastTapTimeRef.current = now;
  }

  function handleTouchCancel() {
    clearLongPressTimer();
    pinchDistanceRef.current = null;
    touchStartRef.current = null;
  }

  function handleWheel(event) {
    if (portalOpen || event.deltaY === 0) return;
    if (event.deltaY > 0 && zoomRef.current === 1) return;
    event.preventDefault();
    event.stopPropagation();
    const sensitivity = event.ctrlKey ? 0.002 : 0.0014;
    const factor = Math.min(1.25, Math.exp(Math.abs(event.deltaY) * sensitivity));
    if (event.deltaY < 0 && zoomRef.current === 1) recordLogoPosition();

    const nextZoom = event.deltaY < 0
      ? Math.min(MAX_ZOOM, zoomRef.current * factor)
      : Math.max(1, zoomRef.current / factor);
    zoomRef.current = nextZoom;
    setZoom(nextZoom);
    if (nextZoom >= PORTAL_THRESHOLD) setPortalOpen(true);
  }

  function resetZoomOnLeave() {
    if (zoomRef.current >= PORTAL_THRESHOLD) return;
    zoomRef.current = 1;
    setZoom(1);
  }

  const isZoomed = zoom > 1;
  const fullscreenOverlay = portalOpen && createPortal(
    <div
      className="zoom-portal-overlay"
      role="dialog"
      aria-label="Secret video"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100dvh',
        zIndex: MAX_Z_INDEX,
        backgroundColor: '#000',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <video
        ref={videoRef}
        className="zoom-portal-video"
        src={`${import.meta.env.BASE_URL}secret.mp4`}
        autoPlay
        controls
        playsInline
        onEnded={closePortal}
        onPlay={() => {
          setVideoNeedsTap(false);
          setVideoPlaybackError('');
        }}
      />
      {videoNeedsTap && (
        <div className="zoom-video-play-fallback">
          {videoPlaybackError && <p role="status">{videoPlaybackError}</p>}
          <button onClick={() => {
            const video = videoRef.current;
            if (!video) return;
            video.play()
              .then(() => {
                setVideoNeedsTap(false);
                setVideoPlaybackError('');
              })
              .catch((error) => {
                setVideoNeedsTap(true);
                setVideoPlaybackError('Playback is still blocked. Use the video controls to try again.');
                console.error('Easter egg video playback failed after user tap:', error);
              });
          }}>
            Tap to play video
          </button>
        </div>
      )}
      <button className="zoom-portal-exit" onClick={closePortal}>
        ✕ Exit
      </button>
    </div>,
    document.body
  );

  return (
    <>
      <span
        className="zoom-logo-anchor"
        onMouseEnter={recordLogoPosition}
        onMouseLeave={resetZoomOnLeave}
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
      >
        <img
          ref={logoRef}
          className="zoom-logo-image"
          src={`${import.meta.env.BASE_URL}logo.png`}
          alt=""
          style={{
            position: isZoomed ? 'fixed' : 'relative',
            left: isZoomed ? `${originRef.current.left}px` : undefined,
            top: isZoomed ? `${originRef.current.top}px` : undefined,
            zIndex: isZoomed ? (zoom >= MAX_ZOOM ? 9994 : 9996) : undefined,
            width: `${LOGO_SIZE}px`,
            height: `${LOGO_SIZE}px`,
            transform: `scale(${zoom})`,
            pointerEvents: isZoomed ? 'none' : 'auto'
          }}
        />
      </span>
      {fullscreenOverlay}
    </>
  );
}
