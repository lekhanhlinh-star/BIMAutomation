import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function AccessibleDialog({
  open,
  onClose,
  title,
  description,
  children,
  maxWidth,
  className = '',
  panelClassName = '',
  bodyClassName = 'mt-5',
}) {
  const panelRef = useRef(null);
  const previousFocus = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    previousFocus.current = document.activeElement;
    const panel = panelRef.current;
    panel?.querySelector(FOCUSABLE)?.focus();
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab' || !panel) return;
      const items = [...panel.querySelectorAll(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); 
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); 
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
      previousFocus.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  let panelWidthStyle = {};
  if (maxWidth) {
    if (maxWidth.includes('6xl') || maxWidth.includes('2xl')) {
      panelWidthStyle = { width: 'min(1240px, 96vw)', maxWidth: '96vw' };
    } else if (maxWidth.includes('5xl') || maxWidth.includes('xl')) {
      panelWidthStyle = { width: 'min(1100px, 95vw)', maxWidth: '95vw' };
    } else if (maxWidth.includes('4xl') || maxWidth.includes('lg')) {
      panelWidthStyle = { width: 'min(920px, 94vw)', maxWidth: '94vw' };
    } else if (maxWidth.includes('3xl')) {
      panelWidthStyle = { width: 'min(768px, 94vw)', maxWidth: '94vw' };
    } else {
      panelWidthStyle = { maxWidth };
    }
  }

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section 
        ref={panelRef} 
        role="dialog" 
        aria-modal="true" 
        aria-labelledby="dialog-title" 
        aria-describedby={description ? 'dialog-description' : undefined} 
        className={`dialog-panel ${panelClassName} ${className}`}
        style={panelWidthStyle}
      >
        <button type="button" onClick={onClose} className="dialog-close" aria-label="Đóng hộp thoại">
          <X size={20} />
        </button>
        {title && (
          <h2 id="dialog-title" className="text-xl font-bold text-[var(--text-primary)] pr-10">
            {title}
          </h2>
        )}
        {description && (
          <p id="dialog-description" className="text-sm text-[var(--text-secondary)] mt-1.5">
            {description}
          </p>
        )}
        <div className={bodyClassName}>{children}</div>
      </section>
    </div>
  );
}
