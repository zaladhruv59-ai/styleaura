import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { deleteUser } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Download, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { db } from '../integrations/firebase';
import { deleteUserOwnedData } from '../services/firestoreService';

export function LoginPage() {
  const navigate = useNavigate();
  const { loginWithGoogle, loginWithEmail, sendPasswordReset, user } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-semibold text-[#111111] mb-2">
          You are signed in
        </h1>
        <p className="text-sm text-[#5C5852] mb-6">{user.email}</p>
        <div className="flex items-center justify-center gap-3">
          <Link
            to="/profile"
            className="px-5 py-2.5 rounded-lg bg-[#111111] text-xs font-semibold text-white"
          >
            Go to Profile
          </Link>
          <Link
            to="/"
            className="px-5 py-2.5 rounded-lg bg-[#F3F0EA] border border-black/10 text-xs font-medium text-[#111111]"
          >
            Home
          </Link>
        </div>
      </div>
    );
  }

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      if (resetMode) {
        await sendPasswordReset(email);
        setMessage('Password reset email sent. Check your inbox.');
      } else {
        await loginWithEmail(email, password);
        navigate('/profile');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Email/password sign-in is not yet enabled in Firebase Console. Use Google Sign-In below, or enable Email/Password under Firebase Auth Sign-in methods.',
        );
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setSubmitting(true);
    try {
      await loginWithGoogle();
      navigate('/profile');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16 text-[#111111]">
      <div className="rounded-xl bg-white border border-black/10 p-8">
        <h1 className="font-display text-2xl font-semibold text-[#111111] mb-1">
          {resetMode ? 'Reset Password' : 'Sign in to StyleAura'}
        </h1>
        <p className="text-sm text-[#5C5852] mb-6">
          Access your synced wishlist, reviews, or authorized admin console.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
            {message}
          </div>
        )}

        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleGoogle()}
          className="w-full py-2.5 px-4 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-white text-sm font-semibold transition-colors mb-5 disabled:opacity-50"
        >
          Continue with Google
        </button>

        <div className="relative flex py-2 items-center mb-5">
          <div className="flex-grow border-t border-black/10" />
          <span className="flex-shrink mx-3 text-xs text-[#78746E]">or email</span>
          <div className="flex-grow border-t border-black/10" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs text-[#5C5852] mb-1.5">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
            />
          </div>

          {!resetMode && (
            <div>
              <label htmlFor="login-password" className="block text-xs text-[#5C5852] mb-1.5">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-sm font-semibold text-white transition-colors disabled:opacity-50"
          >
            {resetMode ? 'Send Reset Link' : 'Sign In'}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between text-xs text-[#5C5852]">
          <button
            type="button"
            onClick={() => setResetMode((r) => !r)}
            className="hover:text-[#111111]"
          >
            {resetMode ? 'Back to sign in' : 'Forgot password?'}
          </button>
          <Link to="/register" className="text-[#FF5532] font-medium hover:underline">
            Create account
          </Link>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { signupWithEmail, loginWithGoogle } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await signupWithEmail(email, password, displayName);
      navigate('/profile');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Email/password registration is not enabled in Firebase Console yet. Use Google Sign-In below or enable Email/Password under Authentication > Sign-in method.',
        );
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16 text-[#111111]">
      <div className="rounded-xl bg-white border border-black/10 p-8">
        <h1 className="font-display text-2xl font-semibold text-[#111111] mb-1">
          Create Customer Account
        </h1>
        <p className="text-sm text-[#5C5852] mb-6">
          Save wishlists, product comparisons, and member reviews.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={submitting}
          onClick={async () => {
            setError('');
            try {
              await loginWithGoogle();
              navigate('/profile');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Google sign-in failed.');
            }
          }}
          className="w-full py-2.5 px-4 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-white text-sm font-semibold transition-colors mb-5"
        >
          Sign up with Google
        </button>

        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label htmlFor="reg-name" className="block text-xs text-[#5C5852] mb-1.5">
              Full Name
            </label>
            <input
              id="reg-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
            />
          </div>
          <div>
            <label htmlFor="reg-email" className="block text-xs text-[#5C5852] mb-1.5">
              Email Address
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
            />
          </div>
          <div>
            <label htmlFor="reg-password" className="block text-xs text-[#5C5852] mb-1.5">
              Password (min 6 chars)
            </label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-sm font-semibold text-white transition-colors"
          >
            Create Account
          </button>
        </form>

        <p className="mt-5 text-xs text-[#5C5852] text-center">
          Already registered?{' '}
          <Link to="/login" className="text-[#FF5532] font-medium hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export function ProfilePage() {
  const navigate = useNavigate();
  const { authReady, user, profile, isAdmin, isBlocked, logout, refreshProfile } =
    useAuth();
  const { wishlistIds, cartItems, clearLocalSessionData } = useStore();
  const [name, setName] = useState(profile?.displayName || user?.displayName || '');
  const [savedMsg, setSavedMsg] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [privacyNotice, setPrivacyNotice] = useState('');

  if (!authReady) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <div className="h-48 rounded-xl bg-[#F3F0EA] border border-black/10 animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-semibold text-[#111111] mb-2">
          Sign in required
        </h1>
        <p className="text-sm text-[#5C5852] mb-6">
          Please sign in to access your customer profile and saved lists.
        </p>
        <Link
          to="/login"
          className="px-5 py-2.5 rounded-lg bg-[#FF5532] text-xs font-semibold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSavedMsg('');
    try {
      await updateDoc(doc(db, 'profiles', user.uid), {
        displayName: name.trim(),
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
      setSavedMsg('Profile updated.');
    } catch (err) {
      setSavedMsg(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleExportMyData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      service: 'StyleAura',
      account: {
        uid: user.uid,
        email: user.email,
        displayName: profile?.displayName || user.displayName || '',
        role: profile?.role || 'customer',
      },
      wishlistProductIds: wishlistIds,
      shortlistItems: cartItems.map((c) => ({
        productId: c.productId,
        variantLabel: c.variantLabel || 'Standard',
        quantity: c.quantity,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `styleaura-account-data-${user.uid.slice(0, 8)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setPrivacyNotice('Account data exported as JSON.');
  };

  const handleDeleteAccountAndData = async () => {
    setDeletingAccount(true);
    setPrivacyNotice('');
    try {
      await deleteUserOwnedData(user.uid);
      clearLocalSessionData();
      try {
        await deleteUser(user);
        navigate('/');
      } catch (authErr) {
        const msg = authErr instanceof Error ? authErr.message : '';
        if (msg.includes('requires-recent-login')) {
          await logout();
          setPrivacyNotice(
            'Your saved Firestore profile, wishlist, and shortlist were deleted. For security, sign in again briefly if you also want to erase your Firebase Authentication record, or email zaladhruv60@gmail.com.',
          );
        } else {
          throw authErr;
        }
      }
    } catch (err) {
      setPrivacyNotice(
        err instanceof Error
          ? err.message
          : 'Could not delete account automatically. Please email zaladhruv60@gmail.com.',
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6 text-[#111111]">
      <div className="rounded-xl bg-white border border-black/10 p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-black/10">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#111111]">
              {profile?.displayName || user.displayName || 'Account Profile'}
            </h1>
            <p className="text-xs text-[#5C5852] mt-1">
              {user.email} · {isAdmin ? 'Administrator' : 'Customer'}
              {isBlocked ? ' · Account Restricted' : ''}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {isAdmin && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Open Admin Panel</span>
              </Link>
            )}
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/');
              }}
              className="px-4 py-2 rounded-lg bg-[#F3F0EA] border border-black/10 text-xs font-medium text-[#111111] hover:border-black/25"
            >
              Sign Out
            </button>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-6 space-y-4 max-w-md">
          <div>
            <label htmlFor="prof-name" className="block text-xs text-[#5C5852] mb-1.5">
              Display Name
            </label>
            <input
              id="prof-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors"
          >
            Save Profile
          </button>
          {savedMsg && <p className="text-xs text-emerald-700">{savedMsg}</p>}
        </form>
      </div>

      <section className="rounded-xl bg-white border border-black/10 p-8 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-[#111111]">
            Privacy &amp; Data Controls
          </h2>
          <p className="text-xs text-[#5C5852] leading-relaxed">
            Download a JSON copy of your StyleAura profile, saved wishlist, and shortlist, or
            permanently remove your saved profile and lists. Review our{' '}
            <Link to="/privacy-policy" className="underline text-[#111111]">
              Privacy Policy
            </Link>{' '}
            for retention details.
          </p>
        </div>

        {privacyNotice && (
          <div className="rounded-lg bg-[#FAF8F5] border border-black/10 p-3 text-xs text-[#111111]">
            {privacyNotice}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportMyData}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#F3F0EA] hover:bg-black/5 border border-black/10 text-xs font-medium text-[#111111]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download My Data (JSON)</span>
          </button>

          {!confirmDeleteOpen ? (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-semibold text-rose-700"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Account &amp; Saved Data</span>
            </button>
          ) : (
            <div className="w-full rounded-xl bg-rose-50 border border-rose-200 p-4 space-y-3 text-xs">
              <p className="font-semibold text-rose-800">
                Confirm permanent deletion of your StyleAura profile, wishlist, and shortlist?
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={() => void handleDeleteAccountAndData()}
                  className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold disabled:opacity-50"
                >
                  {deletingAccount ? 'Deleting...' : 'Confirm Permanent Deletion'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="px-4 py-2 rounded-lg bg-white border border-black/15 text-[#111111] font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
