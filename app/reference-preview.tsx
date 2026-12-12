'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CircleHelp, Download, FileText, Minus, Plus, X } from 'lucide-react';
import ReferencePdfPage from './reference-pdf-page';

export default function ReferencePreview({ href, title, label, compact = false }: {
  href: string; title: string; label: string; compact?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(100);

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
      href={href} title={title} aria-label={compact ? 'View reference PDF · ' + label : undefined} aria-haspopup="dialog" onClick={event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !dialog.current) return;
      event.preventDefault();
      setZoom(100);
      dialog.current.showModal();
      setOpen(true);
    }}>{compact ? <CircleHelp size={20} aria-hidden="true" />
      : <><FileText size={18} aria-hidden="true" /><span><strong>View reference PDF</strong><small>{label}</small></span></>}</a>
    <dialog className="reference-preview" ref={dialog} aria-labelledby={heading} onClose={() => setOpen(false)}>
      <header>
        <h2 id={heading}>{title}</h2>
        <form method="dialog"><button autoFocus className="icon-button" aria-label="Close PDF preview" title="Close">
          <X size={18} aria-hidden="true" />
        </button></form>
      </header>
      {open && <ReferencePdfPage href={href} title={title} zoom={zoom} onZoom={setZoom} />}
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
