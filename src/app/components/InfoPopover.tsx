'use client';

import { createPortal } from 'react-dom';
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';

export default function InfoPopover({ title, children, className = '', interactive = false }: { title: string; children: ReactNode; className?: string; interactive?: boolean }) {
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [panelPosition, setPanelPosition] = useState<CSSProperties | null>(null);
  const id = useId();
  const titleId = useId();
  const root = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const updateViewport = () => setMobile(window.innerWidth <= 600);
    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    if (!open) return;
    const positionPanel = () => {
      const anchor = trigger.current?.getBoundingClientRect();
      const popup = panel.current;
      if (!mobile || !anchor || !popup) return;
      const margin = 12;
      const width = Math.min(popup.offsetWidth || 290, window.innerWidth - margin * 2);
      const left = Math.max(margin, Math.min(anchor.left, window.innerWidth - width - margin));
      const below = anchor.bottom + 8;
      const top = below + popup.offsetHeight <= window.innerHeight - margin
        ? below
        : Math.max(margin, anchor.top - popup.offsetHeight - 8);
      setPanelPosition({ left, top, width });
    };
    positionPanel();
    window.addEventListener('resize', positionPanel);
    window.addEventListener('scroll', positionPanel, true);
    if (interactive) panel.current?.querySelector<HTMLElement>('a, button, input, select, textarea, [tabindex]:not([tabindex="-1"])')?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node &&
        !root.current?.contains(event.target) &&
        !panel.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => {
      window.removeEventListener('resize', positionPanel);
      window.removeEventListener('scroll', positionPanel, true);
      document.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('mousedown', closeOnOutsideClick);
    };
  }, [interactive, mobile, open]);

  const popup = open && <span className={`info-popover-panel${mobile ? ' info-popover-panel-mobile' : ''}`} id={id} ref={panel} role={interactive ? 'dialog' : 'tooltip'} aria-labelledby={interactive ? titleId : undefined} style={mobile ? panelPosition ?? { visibility: 'hidden' } : undefined}>
    <strong id={interactive ? titleId : undefined}>{title}</strong>
    <span>{children}</span>
  </span>;

  return <span className={`info-popover ${className}`.trim()} ref={root}>
    <button
      type="button"
      className="info-popover-trigger"
      ref={trigger}
      aria-label={`Information: ${title}`}
      aria-expanded={open}
      aria-controls={id}
      aria-haspopup={interactive ? 'dialog' : undefined}
      aria-describedby={open && !interactive ? id : undefined}
      onClick={() => {
        setPanelPosition(null);
        setOpen((value) => !value);
      }}
    >i</button>
    {mobile && popup && typeof document !== 'undefined' ? createPortal(popup, document.body) : popup}
  </span>;
}
