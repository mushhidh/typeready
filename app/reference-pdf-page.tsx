'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

export default function ReferencePdfPage({ href, title, zoom, onZoom }: {
  href: string; title: string; zoom: number; onZoom: (zoom: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const currentZoom = useRef(zoom);
  const anchor = useRef<{ x: number; y: number; clientX: number; clientY: number } | null>(null);
  const [ratio, setRatio] = useState<number>();
  const [failed, setFailed] = useState(false);

  useLayoutEffect(() => {
    currentZoom.current = zoom;
    const point = anchor.current;
    const viewport = scroller.current;
    const page = canvas.current?.getBoundingClientRect();
    anchor.current = null;
    if (!point || !viewport || !page) return;
    viewport.scrollLeft += page.left + point.x * page.width - point.clientX;
    viewport.scrollTop += page.top + point.y * page.height - point.clientY;
  }, [zoom]);

  useEffect(() => {
    const viewport = scroller.current;
    if (!viewport || !ratio) return;
    let pinch: { distance: number; zoom: number; x: number; y: number } | null = null;
    function handlePinch(event: TouchEvent) {
      if (event.touches.length !== 2) {
        pinch = null;
        return;
      }
      if (event.cancelable) event.preventDefault();
      const [first, second] = Array.from(event.touches);
      const distance = Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
      const clientX = (first.clientX + second.clientX) / 2;
      const clientY = (first.clientY + second.clientY) / 2;
      const page = canvas.current?.getBoundingClientRect();
      if (!page?.width || !page.height || !distance) return;
      if (!pinch) {
        pinch = { distance, zoom: currentZoom.current, x: (clientX - page.left) / page.width,
          y: (clientY - page.top) / page.height };
        return;
      }
      const next = Math.max(50, Math.min(300, Math.round(pinch.zoom * distance / pinch.distance)));
      if (next === currentZoom.current) return;
      anchor.current = { x: pinch.x, y: pinch.y, clientX, clientY };
      onZoom(next);
    }
    function endPinch() { pinch = null; }
    viewport.addEventListener('touchstart', handlePinch, { passive: false });
    viewport.addEventListener('touchmove', handlePinch, { passive: false });
    viewport.addEventListener('touchend', endPinch);
    viewport.addEventListener('touchcancel', endPinch);
    return () => {
      viewport.removeEventListener('touchstart', handlePinch);
      viewport.removeEventListener('touchmove', handlePinch);
      viewport.removeEventListener('touchend', endPinch);
      viewport.removeEventListener('touchcancel', endPinch);
    };
  }, [onZoom, ratio]);

  useEffect(() => {
    const abort = new AbortController();
    async function render() {
      const response = await fetch(href, { signal: abort.signal });
      if (!response.ok) throw new Error('PDF unavailable');
      const bytes = new Uint8Array(await response.arrayBuffer());
      const { getDocumentProxy, registerImageDecoders } = await import('unpdf');
      await registerImageDecoders();
      if (abort.signal.aborted) return;
      const pdf = await getDocumentProxy(bytes);
      try {
        const page = await pdf.getPage(1);
        const image = canvas.current;
        if (!image || abort.signal.aborted) return;
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 2400 / Math.max(size.width, size.height) });
        image.width = Math.ceil(viewport.width);
        image.height = Math.ceil(viewport.height);
        const task = page.render({ canvas: image, viewport });
        const cancel = () => task.cancel();
        abort.signal.addEventListener('abort', cancel, { once: true });
        try {
          await task.promise;
          if (!abort.signal.aborted) setRatio(size.width / size.height);
        } finally {
          abort.signal.removeEventListener('abort', cancel);
        }
      } finally {
        await pdf.loadingTask.destroy();
      }
    }
    render().catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => abort.abort();
  }, [href]);

  return <div className="reference-pdf-viewport" ref={scroller}>
    {failed && <p role="alert">The preview couldn’t load. Use Download referenced page below.</p>}
    {!ratio && !failed && <p role="status">Loading PDF…</p>}
    <div className="reference-pdf-sheet" hidden={!ratio} style={{ '--pdf-ratio': ratio, '--pdf-zoom': zoom / 100 } as CSSProperties}>
      <canvas ref={canvas} role="img" aria-label={title} />
    </div>
  </div>;
}
