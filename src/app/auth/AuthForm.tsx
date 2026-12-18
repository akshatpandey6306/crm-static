'use client';

import Link from 'next/link';
import { FormEvent, useRef, useState } from 'react';
import { crmApiFetch } from '../../lib/api-client';
import InfoPopover from '../components/InfoPopover';

type AuthMode = 'signin' | 'signup';
type SignupType = 'workspace' | 'join';
type LoginCredentials = { email: string; password: string; rememberMe: boolean };
type LoginDevice = { sessionId: string; deviceLabel: string; lastSeenAt: string };
type AuthApiPayload = {
  code?: string;
  error?: {
    code?: string;
    message?: string | string[];
    details?: { devices?: unknown };
  };
  message?: string;
  user?: unknown;
  organization?: unknown;
  isPlatformAdmin?: boolean;
};

async function readAuthPayload(response: Response): Promise<AuthApiPayload> {
  const body = await response.text();
  if (!body) return {};
  try {
    const payload: unknown = JSON.parse(body);
    return payload && typeof payload === 'object' && !Array.isArray(payload) ? payload as AuthApiPayload : {};
  } catch {
    return {};
  }
}

export default function AuthForm({ mode }: { mode: AuthMode }) {
  const isSignup = mode === 'signup';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [signupType, setSignupType] = useState<SignupType>('workspace');
  const [pendingOtpEmail, setPendingOtpEmail] = useState('');
  const [signupComplete, setSignupComplete] = useState(false);
  const [deviceChoices, setDeviceChoices] = useState<LoginDevice[]>([]);
  const [pendingLogin, setPendingLogin] = useState<LoginCredentials | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const requestInFlight = useRef(false);

  function clearPendingDeviceChoices() {
    setDeviceChoices([]);
    setPendingLogin(null);
    setError('');
  }

  async function signIn(credentials: LoginCredentials, revokeDeviceSessionId?: string) {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await crmApiFetch('/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...credentials,
          ...(revokeDeviceSessionId ? { revokeDeviceSessionId } : {}),
        }),
      });
      const payload = await readAuthPayload(response);
      if (!response.ok) {
        const code = payload?.code ?? payload?.error?.code;
        const message = payload?.error?.message ?? payload?.message ?? 'We could not sign you in. Check your details and try again.';
        if (code === 'device_limit_reached') {
          const devices = payload.error?.details?.devices;
          if (Array.isArray(devices)) {
            setDeviceChoices(devices.filter((device): device is LoginDevice => Boolean(
              device
              && typeof device === 'object'
              && 'sessionId' in device
              && typeof device.sessionId === 'string'
              && 'deviceLabel' in device
              && typeof device.deviceLabel === 'string'
              && 'lastSeenAt' in device
              && typeof device.lastSeenAt === 'string',
            )));
            setPendingLogin(credentials);
            setError(Array.isArray(message) ? message.join(', ') : message);
            return;
          }
        }
        const readableMessage = response.status >= 500 || code === 'internal_error'
          ? `The sign-in service returned an error (${response.status}). Check that the API is running and its database migrations are current.`
          : message;
        throw new Error(Array.isArray(readableMessage) ? readableMessage.join(', ') : readableMessage);
      }
      setDeviceChoices([]);
      setPendingLogin(null);
      sessionStorage.setItem('myr.loginAt', String(Date.now()));
      sessionStorage.setItem('myr.user', JSON.stringify(payload.user));
      if (payload.organization) sessionStorage.setItem('myr.organization', JSON.stringify(payload.organization));
      // Set cookie for middleware auth check (no backend)
      document.cookie = 'myr_session=demo; Path=/; SameSite=Lax';
      window.location.assign(payload.isPlatformAdmin ? '/control-panel' : payload.organization ? '/' : '/join-workspace');
    } catch (caught) {
      setError(caught instanceof Error && caught.message.includes('fetch')
        ? 'Could not reach the CRM API. Start the API server and try again.'
        : caught instanceof Error ? caught.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
      requestInFlight.current = false;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestInFlight.current) return;
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (!isSignup) {
      setDeviceChoices([]);
      setPendingLogin(null);
      await signIn({
        email: String(values.email ?? ''),
        password: String(values.password ?? ''),
        rememberMe: values.rememberMe === 'on',
      });
      return;
    }

    requestInFlight.current = true;
    setBusy(true);
    setError('');
    setSuccess('');
    const verifyingSignup = Boolean(pendingOtpEmail);
    try {
      const response = await crmApiFetch(`/auth/${verifyingSignup ? 'signup/verify' : 'signup'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(verifyingSignup
          ? { email: pendingOtpEmail, otp: values.otp }
          : values),
      });
      const payload = await readAuthPayload(response);
      if (!response.ok) {
        const code = payload?.code ?? payload?.error?.code;
        if (!verifyingSignup && signupType === 'workspace' && code === 'signup_otp_delivery_failed') {
          setPendingOtpEmail(String(values.email ?? '').trim().toLowerCase());
        }
        const message = response.status >= 500 || code === 'internal_error'
          ? `The account service returned an error (${response.status}). Check that the API is running and its database migrations are current.`
          : payload?.error?.message ?? payload?.message ?? 'We could not create your account. Check your details and try again.';
        throw new Error(Array.isArray(message) ? message.join(', ') : message);
      }
      if (verifyingSignup) {
        setSignupComplete(true);
        setPendingOtpEmail('');
        setSuccess(payload.message ?? 'Your account is verified. You can now sign in.');
      } else if (signupType === 'workspace') {
        setPendingOtpEmail(String(values.email ?? '').trim().toLowerCase());
        setSuccess(payload.message ?? 'Enter the verification code sent to the signup verification email.');
      } else {
        setSuccess(payload.message ?? 'Account created. Sign in to request access to your workspace.');
      }
    } catch (caught) {
      setError(caught instanceof Error && caught.message.includes('fetch')
        ? 'Could not reach the CRM API. Start the API server and try again.'
        : caught instanceof Error ? caught.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
      requestInFlight.current = false;
    }
  }

  async function resendSignupOtp() {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const response = await crmApiFetch('/auth/signup/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: pendingOtpEmail }),
      });
      const payload = await readAuthPayload(response);
      if (!response.ok) {
        const message = payload?.error?.message ?? payload?.message ?? 'We could not send a new verification code.';
        throw new Error(Array.isArray(message) ? message.join(', ') : message);
      }
      setSuccess(payload.message ?? 'A new verification code was sent.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
      requestInFlight.current = false;
    }
  }

  return (
    <>
      <span className="premium-auth-eyebrow">{isSignup ? 'GET STARTED' : 'WELCOME BACK'}</span>
      <h2 className="premium-auth-heading">{isSignup ? 'Create your workspace' : 'Sign in to your workspace'}</h2>
      <p className="premium-auth-copy">{isSignup ? 'Create a workspace or ask your team admin for access.' : 'Pick up where you left off. Your business workspace is waiting.'}</p>
        <form className="auth-form premium-auth-form" method="post" onSubmit={submit}>
          {isSignup && !pendingOtpEmail && !signupComplete && <>
            <label htmlFor="auth-account-type">Account type</label><select id="auth-account-type" name="accountType" value={signupType} onChange={(event) => setSignupType(event.target.value as SignupType)}><option value="workspace">Create a new workspace</option><option value="join">Join an existing workspace</option></select>
            <label htmlFor="auth-name">Your name</label><input id="auth-name" name="name" type="text" autoComplete="name" placeholder="Maya Chen" required minLength={2} />
            {signupType === 'workspace'
              ? <><label htmlFor="auth-org">Workspace name</label><input id="auth-org" name="organizationName" type="text" placeholder="Studio North" required minLength={2} /></>
              : <p className="auth-subtitle">Ask your workspace admin to create your employee account. Then sign in with the work email and password they provide.</p>}
          </>}
          {isSignup
            ? pendingOtpEmail
              ? <>
                <p className="auth-subtitle">Enter the six-digit code sent to the workspace signup verification email. The code expires in 10 minutes.</p>
                <label htmlFor="auth-signup-otp">Verification code</label>
                <input id="auth-signup-otp" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
              </>
              : signupComplete ? null : <>
                <label htmlFor="auth-email">Work email</label><input id="auth-email" name="email" type="email" autoComplete="email" placeholder="you@company.com" required />
              </>
            : <>
              <label htmlFor="auth-email">Work email</label><input id="auth-email" name="email" type="email" autoComplete="email" placeholder="you@company.com" value={emailInput} onChange={(e) => { setEmailInput(e.target.value); clearPendingDeviceChoices(); }} required />
            </>}
          {(!isSignup || (!pendingOtpEmail && !signupComplete)) && <>
            <div className="auth-password-label premium-auth-password-label"><label htmlFor="auth-password">Password</label></div>
            <div className="auth-password-wrap premium-auth-password-wrap"><input id="auth-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={isSignup ? 'new-password' : 'current-password'} placeholder={isSignup ? 'At least 8 characters' : 'Enter your password'} minLength={8} value={passwordInput} onChange={(e) => { setPasswordInput(e.target.value); if (!isSignup) clearPendingDeviceChoices(); }} required /><button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button></div>
          </>}
          {!isSignup && <label className="premium-auth-remember"><input name="rememberMe" type="checkbox" onChange={clearPendingDeviceChoices} />Remember me on this device</label>}
          {error && <div className="auth-error premium-auth-error" role="alert">{error}</div>}
          {deviceChoices.length > 0 && pendingLogin && <section className="auth-device-choices" aria-label="Sign out another device to continue">
            <p className="auth-subtitle">Choose a device to sign out. Its sessions will end, and this device will be signed in.</p>
            {deviceChoices.map((device) => <button
              className="button button-secondary auth-device-choice"
              type="button"
              key={device.sessionId}
              disabled={busy}
              onClick={() => void signIn(pendingLogin, device.sessionId)}
            >
              {busy ? 'Signing in…' : `Sign out ${device.deviceLabel} · last active ${new Date(device.lastSeenAt).toLocaleString()} and continue`}
            </button>)}
          </section>}
          {success && <div className="auth-success premium-auth-success" role="status">{success} {(!isSignup || signupType === 'join' || signupComplete) && <Link href="/sign-in">Go to sign in</Link>}</div>}
          {pendingOtpEmail && <button className="auth-switch premium-auth-switch" type="button" onClick={resendSignupOtp} disabled={busy}>Resend verification code</button>}
          {!signupComplete && <button className="auth-submit premium-auth-submit" type="submit" disabled={busy || (Boolean(success) && !pendingOtpEmail)}>{busy ? <><span className="auth-spinner" /> {pendingOtpEmail ? 'Verifying…' : isSignup ? 'Creating workspace…' : 'Signing in…'}</> : <>{pendingOtpEmail ? 'Verify account' : isSignup ? 'Create account' : 'Sign in to LeadPilot'} <span aria-hidden="true">→</span></>}</button>}
        </form>
        {!isSignup && <p className="auth-switch premium-auth-switch"><Link href="/forgot-password">Forgot password?</Link></p>}
        {isSignup
          ? <p className="auth-switch premium-auth-switch">Already have an account? <Link href="/sign-in">Sign in</Link></p>
          : <>
            <div className="auth-signin-info"><InfoPopover title="Sign-in and workspace access">Use the work email and password provided by your workspace admin. You will only see workspaces where your account has active membership.</InfoPopover></div>
            <div className="demo-credentials" style={{
              marginTop: '1.5rem',
              padding: '1rem',
              background: 'linear-gradient(135deg, #efedff 0%, #f5f4fb 100%)',
              borderRadius: '0.75rem',
              fontSize: '0.875rem',
              color: '#20213c',
              border: '2px solid #e9e7f2',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
            }}>
              <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', fontWeight: 600, color: '#20213c'}}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{color: '#6653d7'}}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>
                <span>Demo Credentials (Click to auto-login)</span>
              </div>
              <div style={{display: 'flex', flexDirection: 'column', gap: '0.5rem'}}>
                <button type="button" onClick={() => { setEmailInput('admin@acme.com'); setPasswordInput('admin123'); signIn({ email: 'admin@acme.com', password: 'admin123', rememberMe: false }); }} style={{
                  display: 'flex', alignItems: 'center', gap: '0.75rem', width: '100%', textAlign: 'left', background: '#6653d7', color: 'white',
                  border: 'none', padding: '0.75rem 1rem', cursor: 'pointer', borderRadius: '0.5rem', fontWeight: 500, fontSize: '0.875rem',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease',
                  boxShadow: '0 2px 8px rgba(13, 148, 136, 0.3)',
                }} onMouseOver={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(13, 148, 136, 0.4)'; }} onMouseOut={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 2px 8px rgba(13, 148, 136, 0.3)'; }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{flexShrink: 0}}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                  <span><strong>Workspace Admin</strong></span>
                  <span style={{marginLeft: 'auto', opacity: 0.9, fontSize: '0.75rem', fontWeight: 400}}>admin@acme.com / admin123</span>
                </button>
                <button type="button" onClick={() => { setEmailInput('employee@acme.com'); setPasswordInput('employee123'); signIn({ email: 'employee@acme.com', password: 'employee123', rememberMe: false }); }} style={{
                  display: 'flex', alignItems: 'center', gap: '0.75rem', width: '100%', textAlign: 'left', background: '#3b82f6', color: 'white',
                  border: 'none', padding: '0.75rem 1rem', cursor: 'pointer', borderRadius: '0.5rem', fontWeight: 500, fontSize: '0.875rem',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease',
                  boxShadow: '0 2px 8px rgba(37, 99, 235, 0.3)',
                }} onMouseOver={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(37, 99, 235, 0.4)'; }} onMouseOut={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 2px 8px rgba(37, 99, 235, 0.3)'; }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{flexShrink: 0}}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                  <span><strong>Employee</strong></span>
                  <span style={{marginLeft: 'auto', opacity: 0.9, fontSize: '0.75rem', fontWeight: 400}}>employee@acme.com / employee123</span>
                </button>
              </div>
              <p style={{marginTop: '0.75rem', fontSize: '0.75rem', color: '#83839d', textAlign: 'center'}}>
                Click a button above to automatically fill the form and sign in.
              </p>
            </div>
          </>}
        <p className="auth-footnote premium-auth-footnote">By continuing, you agree to your workspace's terms and privacy policy.</p>
    </>
  );
}
