'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { crmApiFetch } from '../../lib/api-client';
import { useTimeGreeting } from './useTimeGreeting';

type User = { id: string; name: string; email: string };
type Profile = { profilePhoto: { url: string } | null };
type AuthState = 'checking' | 'signed-in' | 'signed-out' | 'unavailable';

function parseUser(value: string | null): User | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<User>;
    return typeof parsed.id === 'string' && typeof parsed.name === 'string' && typeof parsed.email === 'string'
      ? { id: parsed.id, name: parsed.name, email: parsed.email }
      : null;
  } catch {
    return null;
  }
}

export function formatSessionDuration(startedAt: number, now: number) {
  const totalSeconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':');
}

export default function ProfileMenu() {
  const greeting = useTimeGreeting();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profilePhotoUrl, setProfilePhotoUrl] = useState('');
  const [authState, setAuthState] = useState<AuthState>('checking');
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const accountRequestSequence = useRef(0);

  const loadAccount = useCallback(async () => {
    const sequence = ++accountRequestSequence.current;
    const isCurrentRequest = () => sequence === accountRequestSequence.current;
    try {
      const response = await crmApiFetch('/auth/me');
      if (!isCurrentRequest()) return;
      if (response.status === 401) {
        setAuthState('signed-out');
        setUser(null);
        setProfilePhotoUrl('');
        setSessionStartedAt(null);
        sessionStorage.removeItem('myr.loginAt');
        return;
      }
      if (!response.ok) throw new Error(`Account request failed (HTTP ${response.status}).`);
      const payload: unknown = await response.json();
      if (!isCurrentRequest()) return;
      if (typeof payload !== 'object' || payload === null || !('user' in payload)) {
        throw new Error('The account API returned an invalid response.');
      }
      const nextUser = (payload as { user?: unknown }).user;
      if (typeof nextUser !== 'object' || nextUser === null ||
          !('id' in nextUser) || !('name' in nextUser) || !('email' in nextUser) ||
          typeof nextUser.id !== 'string' || typeof nextUser.name !== 'string' || typeof nextUser.email !== 'string') {
        throw new Error('The account API returned an invalid user.');
      }
      const currentUser = { id: nextUser.id, name: nextUser.name, email: nextUser.email };
      const savedSessionStartedAt = Number(sessionStorage.getItem('myr.loginAt'));
      const nextSessionStartedAt = Number.isSafeInteger(savedSessionStartedAt) && savedSessionStartedAt > 0
        ? savedSessionStartedAt
        : Date.now();
      if (nextSessionStartedAt !== savedSessionStartedAt) sessionStorage.setItem('myr.loginAt', String(nextSessionStartedAt));
      setSessionStartedAt(nextSessionStartedAt);
      setCurrentTime(Date.now());
      setAuthState('signed-in');
      setUser(currentUser);
      sessionStorage.setItem('myr.user', JSON.stringify({ ...nextUser, ...currentUser }));
      const profileResponse = await crmApiFetch('/organizations/members/me/profile');
      if (!isCurrentRequest()) return;
      if (!profileResponse.ok) throw new Error(`Profile request failed (HTTP ${profileResponse.status}).`);
      const profilePayload: unknown = await profileResponse.json();
      if (!isCurrentRequest()) return;
      if (typeof profilePayload !== 'object' || profilePayload === null || !('data' in profilePayload) ||
          typeof profilePayload.data !== 'object' || profilePayload.data === null) {
        throw new Error('The profile API returned an invalid response.');
      }
      const photo = (profilePayload.data as Profile).profilePhoto;
      setProfilePhotoUrl(photo && typeof photo.url === 'string' ? photo.url : '');
      setError('');
    } catch (cause) {
      if (!isCurrentRequest()) return;
      setAuthState('unavailable');
      setError(cause instanceof Error ? cause.message : 'Account details are unavailable.');
    }
  }, []);

  useEffect(() => {
    if (authState !== 'signed-in' || sessionStartedAt === null) return;
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [authState, sessionStartedAt]);

  useEffect(() => {
    const cachedUser = parseUser(sessionStorage.getItem('myr.user'));
    if (cachedUser) {
      setUser(cachedUser);
      setAuthState('signed-in');
    }
    void loadAccount();
    const reload = () => void loadAccount();
    window.addEventListener('myr:organization-changed', reload);
    window.addEventListener('myr:profile-changed', reload);
    return () => {
      accountRequestSequence.current += 1;
      window.removeEventListener('myr:organization-changed', reload);
      window.removeEventListener('myr:profile-changed', reload);
    };
  }, [loadAccount]);

  async function signOut() {
    setSigningOut(true);
    setError('');
    try {
      const response = await crmApiFetch('/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error(`Sign out failed (HTTP ${response.status}). Please try again.`);
      sessionStorage.removeItem('myr.session');
      sessionStorage.removeItem('myr.loginAt');
      sessionStorage.removeItem('myr.user');
      sessionStorage.removeItem('myr.organization');
      window.location.assign('/sign-in');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign out. Please try again.');
      setSigningOut(false);
    }
  }

  const displayName = user?.name ?? (authState === 'checking' ? 'Loading account…' : 'Account');
  const initials = user?.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() ?? '·';
  return <div className="profile-control">
    <button className="profile-button" type="button" aria-label={`Account: ${displayName}`} title={displayName} aria-expanded={open} onClick={() => {
      const next = !open;
      setOpen(next);
      if (next) void loadAccount();
    }}>
      <span className="avatar avatar-maya">{profilePhotoUrl ? <img src={profilePhotoUrl} alt="" /> : initials}</span>
      <span className="profile-copy"><small>{greeting}</small><strong>{displayName}</strong></span>
      <span className="profile-more" aria-hidden="true">⌄</span>
    </button>
    {open && <div className="profile-menu" role="menu">
      {user && <div className="profile-menu-user">
        <strong>{greeting}, {user.name.split(/\s+/)[0]}</strong>
        <span>{user.email}</span>
      </div>}
      {authState === 'signed-in' ? <>
        <Link href="/profile" role="menuitem" onClick={() => setOpen(false)}>View profile <span>→</span></Link>
        {sessionStartedAt !== null && <div className="profile-session-duration" role="timer" aria-label="Signed-in duration" aria-live="off"><span>Signed in</span><strong>{formatSessionDuration(sessionStartedAt, currentTime)}</strong></div>}
        <button type="button" role="menuitem" onClick={() => void signOut()} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'} <span>↗</span></button>
      </> : authState === 'signed-out' ? <Link href="/sign-in" role="menuitem">Sign in <span>→</span></Link> : <span role="status">{authState === 'checking' ? 'Checking account…' : 'Account details unavailable'}</span>}
      {error && <p className="profile-menu-error" role="alert">{error}</p>}
    </div>}
  </div>;
}
