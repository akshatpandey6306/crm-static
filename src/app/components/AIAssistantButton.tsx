'use client';

import { createPortal } from 'react-dom';
import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

function AssistantBot({ className }: { className: string }) {
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  return (
    <svg className={className} viewBox="0 0 56 52" aria-hidden="true">
      <defs>
        <linearGradient id={`${gradientId}-shell`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" className="ai-assistant-shell-light" />
          <stop offset="1" className="ai-assistant-shell-dark" />
        </linearGradient>
        <linearGradient id={`${gradientId}-body`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0" className="ai-assistant-body-light" />
          <stop offset="1" className="ai-assistant-body-dark" />
        </linearGradient>
      </defs>
      <ellipse className="ai-assistant-shadow" cx="26" cy="47" rx="14" ry="2.5" />
      <path className="ai-assistant-neck" d="M22 36h9v5h-9z" />
      <path className="ai-assistant-body" fill={`url(#${gradientId}-body)`} d="M14 39c0-3 2-5 5-5h15c3 0 5 2 5 5v5H14z" />
      <path className="ai-assistant-chest" d="M23 39h7v4h-7z" />
      <path className="ai-assistant-antenna" d="M25 9V6" />
      <circle className="ai-assistant-antenna-light" cx="25" cy="4.5" r="3" />
      <rect className="ai-assistant-ear" x="5" y="20" width="7" height="12" rx="3.5" />
      <rect className="ai-assistant-ear" x="39" y="20" width="7" height="12" rx="3.5" />
      <rect className="ai-assistant-shell" fill={`url(#${gradientId}-shell)`} x="10" y="10" width="31" height="29" rx="12" />
      <rect className="ai-assistant-screen" x="14" y="16" width="23" height="17" rx="7" />
      <circle className="ai-assistant-eye" cx="21" cy="23" r="2.1" />
      <circle className="ai-assistant-eye" cx="30" cy="23" r="2.1" />
      <path className="ai-assistant-smile" d="M22 28c1.2 1.3 2.4 1.8 3.6 1.8s2.4-.5 3.6-1.8" />
      <circle className="ai-assistant-cheek" cx="17.5" cy="27.5" r="1.2" />
      <circle className="ai-assistant-cheek" cx="34" cy="27.5" r="1.2" />
      <path className="ai-assistant-highlight" d="M17 12c2-1.4 4.1-2 6.4-2" />
      <g className="ai-assistant-wave">
        <path className="ai-assistant-arm" d="M39 37c5-2 7-6 8-11" />
        <path className="ai-assistant-hand" d="m46 27 1-6m-1 6 5-5m-5 5-4-5" />
      </g>
    </svg>
  );
}

export default function AIAssistantButton() {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateLayout = () => {
      const mobile = window.innerWidth <= 600;
      setIsMobile(mobile);
      setContainer(mobile ? buttonRef.current?.closest('.app-shell') ?? null : null);
    };
    updateLayout();
    window.addEventListener('resize', updateLayout);
    return () => window.removeEventListener('resize', updateLayout);
  }, []);

  useEffect(() => {
    if (!open) return;

    const positionPopover = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const margin = 12;
      const gap = 12;
      const width = Math.min(340, window.innerWidth - margin * 2);
      const spaceOnRight = window.innerWidth - rect.right - gap - margin;
      const left = spaceOnRight >= width
        ? rect.right + gap
        : Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
      const idealTop = rect.top - 204 - gap;
      const top = Math.max(margin, Math.min(idealTop, window.innerHeight - 204 - margin));
      setPosition({ left, top });
    };

    positionPopover();
    window.addEventListener('resize', positionPopover);
    window.addEventListener('scroll', positionPopover, true);
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node &&
        !buttonRef.current?.contains(event.target) &&
        !popoverRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => {
      window.removeEventListener('resize', positionPopover);
      window.removeEventListener('scroll', positionPopover, true);
      window.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeOnOutsideClick);
    };
  }, [open]);

  const launcher = (
    <div
      className="ai-assistant-widget"
      style={isMobile ? { left: 'auto', top: 'auto', right: 16, bottom: 'calc(72px + env(safe-area-inset-bottom, 0px))' } : undefined}
    >
      <button
        ref={buttonRef}
        className="ai-assistant-button"
        type="button"
        aria-label="Open AI assistant, coming soon."
        title="AI assistant"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <AssistantBot className="ai-assistant-bot" />
        <span className="ai-assistant-copy">
          <strong>AI assistant</strong>
          <small>Coming soon</small>
        </span>
        <span className="ai-assistant-spark" aria-hidden="true">✦</span>
      </button>
      {open && position && (
        <div
          ref={popoverRef}
          className="ai-assistant-popover"
          id={panelId}
          role="dialog"
          aria-label="AI assistant preview"
          style={position}
        >
          <div className="ai-assistant-popover-top">
            <button type="button" className="ai-assistant-close" aria-label="Close AI assistant popup" onClick={() => setOpen(false)}>×</button>
          </div>
          <div className="ai-assistant-popover-main">
            <AssistantBot className="ai-assistant-popover-bot" />
            <div className="ai-assistant-popover-copy">
              <strong>Hello!</strong>
              <span>Your AI assistant is coming soon.</span>
            </div>
          </div>
          <div className="ai-assistant-popover-footer">
            <span>Something helpful is on the way</span>
            <span aria-hidden="true">✦</span>
          </div>
        </div>
      )}
    </div>
  );
  return isMobile ? (container ? createPortal(launcher, container) : null) : launcher;
}
