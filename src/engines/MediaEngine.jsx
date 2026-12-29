// src/engines/MediaEngine.jsx
import { useEffect, useRef, useState } from 'preact/hooks';
import { isLoading, setTabActions, setTabNav } from '../store';

export function MediaEngine({ tab }) {
  const [mediaUrl, setMediaUrl] = useState('');
  const [startTime, setStartTime] = useState('00:00:00');
  const [duration, setDuration] = useState('00:00:10');
  const [showTrimBar, setShowTrimBar] = useState(false);
  const ffmpegRef = useRef(null);
  const videoRef = useRef(null);

  const ext = tab.name.split('.').pop().toLowerCase();
  const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext);

  useEffect(() => {
    let objectUrl = '';

    async function loadMedia() {
      const file = await tab.adapter.getFile();
      // Creates a direct disk-backed stream URL (works on multi-GB videos instantly)
      objectUrl = URL.createObjectURL(file);
      setMediaUrl(objectUrl);

      if (!isImage) {
        setTabActions(tab.id, [
          { label: '✂️ Trim Video/Audio', onClick: () => setShowTrimBar(v => !v) }
        ]);
        setTabNav(tab.id, {
          prevLabel: '◀ -5s',
          nextLabel: '+5s ▶',
          onPrev: () => {
            if (videoRef.current) videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 5);
          },
          onNext: () => {
            if (videoRef.current) videoRef.current.currentTime += 5;
          }
        });
      }
    }

    loadMedia();

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      ffmpegRef.current?.terminate();
      ffmpegRef.current = null;
      setTabActions(tab.id, []);
      setTabNav(tab.id, null);
    };
  }, [tab.id, tab.adapter, isImage]);

  async function runFFmpegTrim() {
    try {
      isLoading.value = true;
      const { FFmpeg } = await import('@ffmpeg/ffmpeg');
      const { fetchFile } = await import('@ffmpeg/util');

      if (!ffmpegRef.current) {
        const ffmpeg = new FFmpeg();
        await ffmpeg.load(); // Downloads core WASM from CDN on first use
        ffmpegRef.current = ffmpeg;
      }

      const ffmpeg = ffmpegRef.current;
      const file = await tab.adapter.getFile();
      const inputName = `input.${ext}`;
      const outputName = `trimmed_${tab.name}`;

      // Write file to FFmpeg virtual FS and stream-copy trim (instant, no re-encoding)
      await ffmpeg.writeFile(inputName, await fetchFile(file));
      await ffmpeg.exec(['-ss', startTime, '-i', inputName, '-t', duration, '-c', 'copy', outputName]);

      const outputData = await ffmpeg.readFile(outputName);
      await tab.adapter.save(outputData);
      alert('Trimmed file exported!');
    } catch (err) {
      console.error('FFmpeg error:', err);
      alert('Trimming failed. Check console for details.');
    } finally {
      isLoading.value = false;
    }
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: '#000', alignItems: 'center', justifyContent: 'center' }}>
      {showTrimBar && !isImage && (
        <div style={{ width: '100%', padding: '0.75rem', background: '#222', color: '#fff', display: 'flex', gap: '1rem', justifyContent: 'center' }}>
          <label>Start: <input value={startTime} onChange={e => setStartTime(e.target.value)} style={{ width: '80px' }} /></label>
          <label>Duration: <input value={duration} onChange={e => setDuration(e.target.value)} style={{ width: '80px' }} /></label>
          <button onClick={runFFmpegTrim}>Export Clip</button>
        </div>
      )}

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', overflow: 'hidden' }}>
        {isImage ? (
          <img src={mediaUrl} alt={tab.name} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
        ) : (
          <video ref={videoRef} src={mediaUrl} controls style={{ maxWidth: '100%', maxHeight: '100%' }} />
        )}
      </div>
    </div>
  );
}
