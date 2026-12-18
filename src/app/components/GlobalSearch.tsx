'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { crmApiFetch } from '../../lib/api-client';
import { useWorkspaceModuleAccess } from './WorkspaceModuleAccess';

const destinations = [
  { label: 'Overview', href: '/', module: null },
  { label: 'Leads', href: '/leads', module: 'leads' },
  { label: 'Contacts', href: '/contacts', module: 'contacts' },
  { label: 'Companies', href: '/companies', module: 'companies' },
  { label: 'Deals', href: '/deals', module: 'deals' },
  { label: 'Contracts', href: '/contracts', module: 'contracts' },
  { label: 'Sales Targets', href: '/sales-targets', module: 'sales-targets' },
  { label: 'Vendors', href: '/vendors', module: 'vendors' },
  { label: 'Billing & Invoicing', href: '/billing-invoicing', module: 'billing-invoicing' },
  { label: 'Activities', href: '/activities', module: 'activities' },
  { label: 'Tasks', href: '/tasks', module: 'tasks' },
  { label: 'Automation', href: '/automation', module: 'automation' },
  { label: 'Reports', href: '/reports', module: 'reports' },
];

type SearchRecord = { id: string; type: string; module?: string; title: string; subtitle: string; href: string };
const SearchIcon = () => <svg aria-hidden="true" className="icon" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24"><path d="m21 21-4.3-4.3M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0Z" /></svg>;

export default function GlobalSearch() {
  const enabledModules = useWorkspaceModuleAccess();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchRecords, setRecords] = useState<SearchRecord[]>([]);
  const records = searchRecords.filter((record) => !record.module || enabledModules?.includes(record.module)).slice(0, 10);
  const [searchError, setSearchError] = useState('');
  const [searching, setSearching] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const normalizedQuery = query.trim();
  const pageMatches = useMemo(() => normalizedQuery
    ? destinations.filter((destination) =>
      destination.label.toLowerCase().includes(normalizedQuery.toLowerCase()) &&
      (destination.module === null || enabledModules?.includes(destination.module)),
    ).slice(0, 5)
    : [], [enabledModules, normalizedQuery]);

  useEffect(() => {
    if (normalizedQuery.length < 2) {
      setRecords([]);
      setSearchError('');
      setSearching(false);
      return;
    }
    setRecords([]);
    setSearchError('');
    setSearching(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void crmApiFetch(`/search?q=${encodeURIComponent(normalizedQuery)}`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error('Search is temporarily unavailable.');
          const payload = await response.json() as { data?: SearchRecord[] };
          if (!controller.signal.aborted) setRecords(Array.isArray(payload.data) ? payload.data : []);
        })
        .catch((cause: unknown) => {
          if (!(cause instanceof Error && cause.name === 'AbortError')) {
            setRecords([]);
            setSearchError(cause instanceof Error ? cause.message : 'Search is temporarily unavailable.');
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [normalizedQuery]);

  useEffect(() => {
    if (mobileOpen) { setOpen(true); input.current?.focus(); }
  }, [mobileOpen]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setMobileOpen(true); setOpen(true); input.current?.focus(); }
      if (event.key === 'Escape') { setOpen(false); setQuery(''); setMobileOpen(false); }
    }
    function outside(event: PointerEvent) {
      if (root.current && !root.current.contains(event.target as Node)) { setOpen(false); setMobileOpen(false); }
    }
    document.addEventListener('keydown', shortcut);
    document.addEventListener('pointerdown', outside);
    return () => { document.removeEventListener('keydown', shortcut); document.removeEventListener('pointerdown', outside); };
  }, []);

  function close() { setOpen(false); setQuery(''); setRecords([]); setSearchError(''); setMobileOpen(false); }

  return <div className={`global-search-root${mobileOpen ? ' mobile-search-open' : ''}`} ref={root}>
    <button className="global-search-mobile-trigger" type="button" aria-label={mobileOpen ? 'Close search' : 'Search workspace'} aria-expanded={mobileOpen} onClick={() => mobileOpen ? close() : setMobileOpen(true)}><SearchIcon /></button>
    <label className="search-box"><SearchIcon /><input ref={input} aria-label="Search workspace" placeholder="Search CRM..." maxLength={120} value={query} onFocus={() => setOpen(true)} onChange={(event) => { setQuery(event.target.value); setOpen(true); }} /><kbd>⌘ K</kbd></label>
    {open && normalizedQuery && <div className="global-search-results" role="listbox" aria-label="Search results">
      {pageMatches.map((match) => <Link key={match.href} href={match.href} role="option" onClick={close}><span>{match.label}</span><span>Page →</span></Link>)}
      {records.map((record) => <Link key={`${record.type}:${record.id}`} href={record.href} role="option" onClick={close}>
        <span><strong>{record.title}</strong><small>{record.type}{record.subtitle ? ` · ${record.subtitle}` : ''}</small></span><span>→</span>
      </Link>)}
      {normalizedQuery.length < 2 ? <p>Type at least 2 characters to search records.</p>
        : searching ? <p>Searching workspace…</p>
          : searchError ? <p role="alert">{searchError}</p>
            : !pageMatches.length && !records.length ? <p>No matching records or pages.</p> : null}
      <small>Searches only records you can access in this workspace</small>
    </div>}
  </div>;
}
