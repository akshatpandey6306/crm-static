'use client';

import { createPortal } from 'react-dom';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { exportDataset, type ExportDataset, type ExportFormat } from '../../lib/data-export';
import { getWorkspaceExportBranding } from '../../lib/workspace-export-branding';
import styles from './ExportMenu.module.css';

const formats: Array<{ value: ExportFormat; label: string }> = [
  { value: 'pdf', label: 'PDF (.pdf)' },
  { value: 'docx', label: 'Word (.docx)' },
  { value: 'csv', label: 'CSV (.csv)' },
];

export default function ExportMenu({
  dataset,
  disabled = false,
  label = 'Export',
}: {
  dataset: ExportDataset | (() => ExportDataset | Promise<ExportDataset>);
  disabled?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadingDataset, setLoadingDataset] = useState(false);
  const [preparedDataset, setPreparedDataset] = useState<ExportDataset | null>(null);
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
  const [selectedColumns, setSelectedColumns] = useState<Set<number>>(new Set());
  const [menuPosition, setMenuPosition] = useState<CSSProperties | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const positionMenu = () => {
      const anchor = buttonRef.current?.getBoundingClientRect();
      const menu = menuRef.current;
      if (!anchor || !menu) return;
      const margin = 8;
      const width = Math.min(menu.offsetWidth || 160, window.innerWidth - margin * 2);
      const left = Math.max(margin, Math.min(anchor.right - width, window.innerWidth - width - margin));
      const below = anchor.bottom + 6;
      const top = below + menu.offsetHeight <= window.innerHeight - margin
        ? below
        : Math.max(margin, anchor.top - menu.offsetHeight - 6);
      setMenuPosition({ left, top, width });
    };
    positionMenu();
    window.addEventListener('resize', positionMenu);
    window.addEventListener('scroll', positionMenu, true);
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node &&
        !rootRef.current?.contains(event.target) &&
        !menuRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', positionMenu);
      window.removeEventListener('scroll', positionMenu, true);
    };
  }, [open, preparedDataset]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingDataset(true);
    setPreparedDataset(null);
    void (async () => {
      try {
        const resolved = typeof dataset === 'function' ? await dataset() : dataset;
        let branded = resolved;
        if (!resolved.workspaceName || resolved.workspaceLogoData === undefined) {
          const branding = await getWorkspaceExportBranding();
          branded = {
            ...resolved,
            workspaceName: resolved.workspaceName || branding.workspaceName,
            workspaceLogoData: resolved.workspaceLogoData === undefined
              ? branding.workspaceLogoData
              : resolved.workspaceLogoData,
          };
        }
        if (!active) return;
        setPreparedDataset(branded);
        setSelectedRows(new Set(branded.rows.map((_, index) => index)));
        setSelectedColumns(new Set(branded.headers.map((_, index) => index)));
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not prepare this export.');
      } finally {
        if (active) setLoadingDataset(false);
      }
    })();
    return () => { active = false; };
  }, [dataset, open]);

  async function exportAs(format: ExportFormat) {
    if (!preparedDataset) return;
    setBusy(true);
    setError('');
    try {
      const columns = [...selectedColumns].sort((a, b) => a - b);
      const rows = [...selectedRows].sort((a, b) => a - b);
      if (!columns.length) throw new Error('Select at least one column to export.');
      if (!rows.length) throw new Error('Select at least one row to export.');
      const selectedDataset: ExportDataset = {
        ...preparedDataset,
        headers: columns.map((index) => preparedDataset.headers[index]),
        rows: rows.map((rowIndex) => columns.map((columnIndex) => preparedDataset.rows[rowIndex]?.[columnIndex])),
      };
      setOpen(false);
      await exportDataset(format, selectedDataset);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not export this data.');
    } finally {
      setBusy(false);
    }
  }

  return <div className={styles.root} ref={rootRef}>
    <button
      ref={buttonRef}
      className="button button-secondary"
      type="button"
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={() => { setError(''); setOpen((current) => !current); }}
      disabled={disabled || busy}
    >
      {busy ? 'Preparing export…' : label} <span aria-hidden="true">⌄</span>
    </button>
    {open && typeof document !== 'undefined' && createPortal(<div ref={menuRef} className={styles.menu} style={{ position: 'fixed', ...(menuPosition ?? {}) }} role="menu" aria-label="Export options">
      {loadingDataset ? <p className={styles.loading}>Preparing export data…</p> : preparedDataset && <>
        <section className={styles.selectionGroup} aria-label="Choose rows">
          <strong>Rows</strong>
          <label><input type="checkbox" checked={selectedRows.size === preparedDataset.rows.length && preparedDataset.rows.length > 0} onChange={(event) => setSelectedRows(event.target.checked ? new Set(preparedDataset.rows.map((_, index) => index)) : new Set())} /> Include all rows</label>
          <div className={styles.selectionList}>
            {preparedDataset.rows.map((row, index) => <label key={index}><input type="checkbox" checked={selectedRows.has(index)} onChange={(event) => setSelectedRows((current) => {
              const next = new Set(current);
              if (event.target.checked) next.add(index);
              else next.delete(index);
              return next;
            })} /><span>Row {index + 1}{row.slice(0, 2).some(Boolean) ? ` — ${row.slice(0, 2).map((value) => String(value ?? '')).filter(Boolean).join(' · ').slice(0, 72)}` : ''}</span></label>)}
          </div>
        </section>
        <section className={styles.selectionGroup} aria-label="Choose columns">
          <strong>Columns</strong>
          <label><input type="checkbox" checked={selectedColumns.size === preparedDataset.headers.length && preparedDataset.headers.length > 0} onChange={(event) => setSelectedColumns(event.target.checked ? new Set(preparedDataset.headers.map((_, index) => index)) : new Set())} /> Include all columns</label>
          <div className={styles.selectionList}>
            {preparedDataset.headers.map((header, index) => <label key={`${header}:${index}`}><input type="checkbox" checked={selectedColumns.has(index)} onChange={(event) => setSelectedColumns((current) => {
              const next = new Set(current);
              if (event.target.checked) next.add(index);
              else next.delete(index);
              return next;
            })} />{header}</label>)}
          </div>
        </section>
        <div className={styles.formats}>
          {formats.map(({ value, label: formatLabel }) => <button key={value} role="menuitem" type="button" onClick={() => void exportAs(value)}>
            {formatLabel}
          </button>)}
        </div>
      </>}
    </div>, document.body)}
    {error && <span className={styles.error} role="alert">{error}</span>}
  </div>;
}
