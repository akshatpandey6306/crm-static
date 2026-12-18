'use client';

import CrmShell from '../components/CrmShell';
import ProfileManager from '../features/profile/ProfileManager';

export default function ProfilePage() {
  return <CrmShell active="My Profile"><ProfileManager /></CrmShell>;
}
