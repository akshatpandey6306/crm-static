'use client';

import { useEffect, useState } from 'react';
import { crmApiFetch } from '../../lib/api-client';
import { useTimeGreeting } from './useTimeGreeting';

type OverviewProfile = {
  name: string;
  role: string;
  department: string | null;
  designation: string | null;
  profilePhoto: { url: string } | null;
};

function parseProfile(value: unknown): OverviewProfile | null {
  if (!value || typeof value !== 'object' || !('data' in value) || !value.data || typeof value.data !== 'object') return null;
  const data = value.data as Record<string, unknown>;
  if (typeof data.name !== 'string' || typeof data.role !== 'string') return null;
  const photo = data.profilePhoto;
  return {
    name: data.name,
    role: data.role,
    department: typeof data.department === 'string' && data.department.trim() ? data.department.trim() : null,
    designation: typeof data.designation === 'string' && data.designation.trim() ? data.designation.trim() : null,
    profilePhoto: photo && typeof photo === 'object' && 'url' in photo && typeof photo.url === 'string'
      ? { url: photo.url }
      : null,
  };
}

export default function OverviewGreeting() {
  const greeting = useTimeGreeting();
  const [profile, setProfile] = useState<OverviewProfile | null>(null);
  const [profileError, setProfileError] = useState('');

  useEffect(() => {
    let active = true;
    let controller = new AbortController();
    const loadProfile = () => {
      controller.abort();
      const requestController = new AbortController();
      controller = requestController;
      setProfile(null);
      setProfileError('');
      void (async () => {
        try {
          const response = await crmApiFetch('/organizations/members/me/profile', { signal: requestController.signal });
          if (!response.ok) throw new Error(`Profile request failed (HTTP ${response.status}).`);
          const nextProfile = parseProfile(await response.json());
          if (!nextProfile) throw new Error('The profile API returned an invalid response.');
          if (active && !requestController.signal.aborted) {
            setProfile(nextProfile);
            setProfileError('');
          }
        } catch (cause) {
          if (active && !requestController.signal.aborted) {
            setProfile(null);
            setProfileError(cause instanceof Error ? cause.message : 'Could not load profile details.');
          }
        }
      })();
    };
    loadProfile();
    window.addEventListener('myr:organization-changed', loadProfile);
    window.addEventListener('myr:profile-changed', loadProfile);
    return () => {
      active = false;
      controller.abort();
      window.removeEventListener('myr:organization-changed', loadProfile);
      window.removeEventListener('myr:profile-changed', loadProfile);
    };
  }, []);

  const initials = profile?.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() ?? '';
  const role = profile?.role.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) ?? '';
  const detail = [profile?.department, profile?.designation, role].filter(Boolean).join(' · ');
  return <div className="overview-greeting">
    <span className="overview-greeting-avatar" aria-hidden="true">
      {profile?.profilePhoto ? <img src={profile.profilePhoto.url} alt="" /> : initials || '·'}
    </span>
    <div>
      <p className="date-label">WORKSPACE OVERVIEW</p>
      <h1>{profile ? `${greeting}, ${profile.name.split(/\s+/)[0]}` : 'Your CRM at a glance'}</h1>
      <p className="welcome-copy">{detail || "Here's what's happening with your workspace today."}</p>
      {profileError && <p className="overview-greeting-error" role="status">Profile details could not be loaded.</p>}
    </div>
  </div>;
}
