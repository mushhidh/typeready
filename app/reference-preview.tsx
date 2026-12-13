'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CircleHelp, Download, FileText, Minus, Plus, X } from 'lucide-react';
import ReferencePdfPage from './reference-pdf-page';

export default function ReferencePreview({ href, title, label, compact = false }: {
  href: string; title: string; label: string; compact?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [expanded, setExpanded] = useState(false);
  const [dragHeight, setDragHeight] = useState<number>();
  const drag = useRef<{ y: number; height: number } | null>(null);

  function closePreview() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) dialog.current?.close();
    else setClosing(true);
  }

  useEffect(() => {
    if (!closing) return;
    const fallback = window.setTimeout(() => dialog.current?.close(), 350);
    return () => window.clearTimeout(fallback);
  }, [closing]);

  useEffect(() => {
    if (!open) return;
    function stopPageZoom(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey) event.preventDefault();
    }
    function stopZoomShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && ['+', '=', '-', '0'].includes(event.key)) event.preventDefault();
    }
    window.addEventListener('wheel', stopPageZoom, { passive: false });
    window.addEventListener('keydown', stopZoomShortcut);
    return () => {
      window.removeEventListener('wheel', stopPageZoom);
      window.removeEventListener('keydown', stopZoomShortcut);
    };
  }, [open]);

  return <>
    <a className={compact ? 'icon-button reference-preview-icon' : 'reference-preview-link'}
      href={href} title={title} aria-label={compact ? 'View reference PDF · ' + label : undefined}
      aria-haspopup="dialog" onClick={event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !dialog.current) return;
      event.preventDefault();
      if (dialog.current.open) return;
      if (!compact) setZoom(100);
      dialog.current.showModal();
      closeButton.current?.focus({ preventScroll: true });
      setOpen(true);
    }}>{compact ? <CircleHelp size={20} aria-hidden="true" />
      : <><FileText size={18} aria-hidden="true" /><span><strong>View reference PDF</strong><small>{label}</small></span></>}</a>
    <dialog className={compact ? 'reference-preview reference-preview-study' : 'reference-preview'}
      ref={dialog} aria-labelledby={heading} data-expanded={expanded} data-closing={closing} style={dragHeight ? { height: dragHeight } : undefined}
      onCancel={event => { event.preventDefault(); closePreview(); }}
      onAnimationEnd={event => {
        if (event.target === event.currentTarget && event.animationName === 'reference-slide-down') event.currentTarget.close();
      }}
      onClose={() => { setOpen(false); setClosing(false); setExpanded(false); setDragHeight(undefined); drag.current = null; }}>
      <header>
        <h2 id={heading}>{compact ? <button type="button" className="reference-sheet-title"
        aria-label={title + (expanded ? ' · Reduce PDF card' : ' · Expand PDF card')} aria-expanded={expanded}
        onClick={event => { if (event.detail === 0) setExpanded(value => !value); }}
        onPointerDown={event => {
          if (event.button !== 0 || !event.isPrimary || !dialog.current) return;
          event.preventDefault();
          drag.current = { y: event.clientY, height: dialog.current.offsetHeight };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          if (!drag.current || !event.isPrimary) return;
          const height = drag.current.height + drag.current.y - event.clientY;
          setDragHeight(Math.max(window.innerHeight * .5, Math.min(window.innerHeight * .94, height)));
        }}
        onPointerUp={event => {
          if (!drag.current || !event.isPrimary) return;
          const delta = drag.current.y - event.clientY;
          setExpanded(value => Math.abs(delta) < 8 ? !value : delta > 0);
          drag.current = null;
          setDragHeight(undefined);
        }}
        onLostPointerCapture={() => { drag.current = null; setDragHeight(undefined); }}>
        {title}
      </button> : title}</h2>
        <button ref={closeButton} type="button" className="icon-button" aria-label="Close PDF preview" title="Close" onClick={closePreview}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      {(compact || open) && <ReferencePdfPage key={href} href={href} title={title} zoom={zoom} onZoom={setZoom} />}
      <footer>
        <div className="reference-zoom" role="group" aria-label="PDF zoom">
          <button type="button" className="icon-button" aria-label="Zoom out" disabled={zoom <= 50}
            onClick={() => setZoom(value => Math.max(50, value - 25))}><Minus size={18} /></button>
          <button type="button" className="button secondary-button" onClick={() => setZoom(100)} aria-label="Reset to fit page">{zoom}%</button>
          <button type="button" className="icon-button" aria-label="Zoom in" disabled={zoom >= 300}
            onClick={() => setZoom(value => Math.min(300, value + 25))}><Plus size={18} /></button>
        </div>
        <a className="icon-button" href={href} download aria-label="Download reference PDF" title="Download reference PDF">
          <Download size={18} aria-hidden="true" />
        </a>
      </footer>
    </dialog>
  </>;
}
