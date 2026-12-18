'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { crmApiFetch } from '../../../lib/api-client';
import InfoPopover from '../../components/InfoPopover';

type AccountProfile = {
  userId: string;
  name: string;
  email: string;
  accountCreatedAt: string;
  organizationName: string;
  role: string;
  department: string | null;
  designation: string | null;
  joinedAt: string;
  profilePhoto: { id: string; url: string; expiresAt: string } | null;
  profilePhotoUnavailable?: boolean;
};

function isProfile(value: unknown): value is AccountProfile {
  if (typeof value !== 'object' || value === null) return false;
  const profile = value as Record<string, unknown>;
  return typeof profile.userId === 'string' &&
    typeof profile.name === 'string' &&
    typeof profile.email === 'string' &&
    typeof profile.accountCreatedAt === 'string' &&
    typeof profile.organizationName === 'string' &&
    typeof profile.role === 'string' &&
    (profile.department === null || typeof profile.department === 'string') &&
    (profile.designation === null || typeof profile.designation === 'string') &&
    typeof profile.joinedAt === 'string' &&
    (profile.profilePhotoUnavailable === undefined || typeof profile.profilePhotoUnavailable === 'boolean') &&
    (profile.profilePhoto === null || (
      typeof profile.profilePhoto === 'object' &&
      profile.profilePhoto !== null &&
      'id' in profile.profilePhoto &&
      'url' in profile.profilePhoto &&
      'expiresAt' in profile.profilePhoto &&
      typeof profile.profilePhoto.id === 'string' &&
      typeof profile.profilePhoto.url === 'string' &&
      typeof profile.profilePhoto.expiresAt === 'string'
    ));
}

async function responseMessage(response: Response) {
  const payload: unknown = await response.json();
  if (typeof payload === 'object' && payload !== null && 'error' in payload &&
      typeof payload.error === 'object' && payload.error !== null && 'message' in payload.error &&
      typeof payload.error.message === 'string') return payload.error.message;
  return `Request failed (HTTP ${response.status}).`;
}

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(date);
}

export default function ProfileManager() {
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadProfile = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const response = await crmApiFetch('/organizations/members/me/profile', { signal });
      if (!response.ok) throw new Error(await responseMessage(response));
      const payload: unknown = await response.json();
      if (typeof payload !== 'object' || payload === null || !('data' in payload) || !isProfile(payload.data)) {
        throw new Error('The profile API returned invalid account details.');
      }
      setProfile(payload.data);
      setName(payload.data.name);
    } catch (cause) {
      if (cause instanceof Error && cause.name === 'AbortError') return;
      setError(cause instanceof Error ? cause.message : 'Could not load your profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadProfile(controller.signal);
    const reload = () => void loadProfile();
    window.addEventListener('myr:organization-changed', reload);
    return () => {
      controller.abort();
      window.removeEventListener('myr:organization-changed', reload);
    };
  }, [loadProfile]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await crmApiFetch('/organizations/members/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (!response.ok) throw new Error(await responseMessage(response));
      const payload: unknown = await response.json();
      const data = typeof payload === 'object' && payload !== null && 'data' in payload ? payload.data : null;
      const updatedName = typeof data === 'object' && data !== null && 'name' in data ? data.name : null;
      if (typeof updatedName !== 'string') {
        throw new Error('The profile API returned an invalid update response.');
      }
      setProfile((current) => current ? { ...current, name: updatedName } : current);
      setName(updatedName);
      setNotice('Your profile was updated.');
      window.dispatchEvent(new Event('myr:profile-changed'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  }

  async function uploadPhoto(file: File | undefined) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'].includes(file.type)) {
      setError('Choose a PNG, JPEG, WebP, GIF, or AVIF image.');
      return;
    }
    if (file.size < 1 || file.size > 2 * 1024 * 1024) {
      setError('Profile photos must be 2 MB or smaller.');
      return;
    }
    setUploading(true);
    setError('');
    setNotice('');
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('purpose', 'profile-photo');
      const uploadResponse = await crmApiFetch('/storage/objects', { method: 'POST', body: form });
      if (!uploadResponse.ok) throw new Error(await responseMessage(uploadResponse));
      const uploadPayload: unknown = await uploadResponse.json();
      if (typeof uploadPayload !== 'object' || uploadPayload === null || !('data' in uploadPayload) ||
          typeof uploadPayload.data !== 'object' || uploadPayload.data === null ||
          !('id' in uploadPayload.data) || typeof uploadPayload.data.id !== 'string') {
        throw new Error('The upload API returned an invalid response.');
      }
      const updateResponse = await crmApiFetch('/organizations/members/me/profile-photo', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ objectId: uploadPayload.data.id }),
      });
      if (!updateResponse.ok) throw new Error(await responseMessage(updateResponse));
      await loadProfile();
      setNotice('Your profile photo was updated.');
      window.dispatchEvent(new Event('myr:profile-changed'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not upload your profile photo.');
    } finally {
      setUploading(false);
    }
  }

  async function removePhoto() {
    setUploading(true);
    setError('');
    setNotice('');
    try {
      const response = await crmApiFetch('/organizations/members/me/profile-photo', { method: 'DELETE' });
      if (!response.ok) throw new Error(await responseMessage(response));
      await loadProfile();
      setNotice('Your profile photo was removed.');
      window.dispatchEvent(new Event('myr:profile-changed'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not remove your profile photo.');
    } finally {
      setUploading(false);
    }
  }

  const initials = profile?.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() ?? '·';
  return <main className="settings-route-content profile-page">
    <header className="profile-page-heading">
      <div><p className="date-label">ACCOUNT / PROFILE</p><h1>Your profile</h1><p className="welcome-copy">Manage your personal account details and workspace profile photo.</p></div>
    </header>
    {notice && <div className="module-notice" role="status">{notice}</div>}
    {error && <div className="leads-error" role="alert">{error}</div>}
    {loading && !profile ? <p role="status">Loading your profile…</p> : profile && <>
      <section className="profile-identity-card panel" aria-label="Profile photo">
        <div className="profile-photo-column">
          <div className="profile-photo-large">{profile.profilePhoto ? <img src={profile.profilePhoto.url} alt={`${profile.name} profile`} /> : initials}</div>
          <div className="profile-photo-actions">
            <label className="button button-primary">{uploading ? 'Uploading…' : profile.profilePhoto ? 'Change photo' : 'Upload photo'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" hidden disabled={uploading} onChange={(event) => { void uploadPhoto(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} /></label>
            {profile.profilePhoto && <button className="button button-secondary" type="button" disabled={uploading} onClick={() => void removePhoto()}>Remove photo</button>}
          </div>
        </div>
        <div className="profile-photo-copy"><span className="auth-step">WORKSPACE MEMBER</span><h2>{profile.name}</h2><p>{profile.organizationName} · {profile.role.replaceAll('_', ' ')}{profile.department ? ` · ${profile.department}` : ''}{profile.designation ? ` · ${profile.designation}` : ''}</p>
          {profile.profilePhotoUnavailable && <p role="status">Your profile details loaded, but the photo is unavailable. Ask your platform administrator to check cloud file storage.</p>}
          <InfoPopover title="Profile photo requirements">Private to your workspace. PNG, JPEG, WebP, GIF, or AVIF · 2 MB maximum.</InfoPopover>
        </div>
      </section>
      <section className="profile-details-grid">
        <form className="panel profile-details-form" onSubmit={(event) => void saveProfile(event)}>
          <span className="auth-step">PERSONAL DETAILS</span><h2>Account information</h2>
          <label>Full name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required disabled={saving} /></label>
          <label>Email address<input value={profile.email} type="email" disabled readOnly /><small>Email changes require a separate verification flow.</small></label>
          <button className="button button-primary" type="submit" disabled={saving || name.trim() === profile.name}>{saving ? 'Saving…' : 'Save profile'}</button>
        </form>
        <section className="panel profile-workspace-details">
          <span className="auth-step">WORKSPACE MEMBERSHIP</span><h2>Membership details</h2>
          <dl><div><dt>Workspace</dt><dd>{profile.organizationName}</dd></div><div><dt>Workspace role</dt><dd>{profile.role.replaceAll('_', ' ')}</dd></div><div><dt>Department</dt><dd>{profile.department ?? 'Not assigned'}</dd></div><div><dt>Designation</dt><dd>{profile.designation ?? 'Not set'}</dd></div><div><dt>Member since</dt><dd>{dateLabel(profile.joinedAt)}</dd></div><div><dt>Account created</dt><dd>{dateLabel(profile.accountCreatedAt)}</dd></div></dl>
          <p>Identity documents such as Aadhaar and PAN are not collected on this profile.</p>
        </section>
      </section>
    </>}
  </main>;
}
