import React, { useEffect, useMemo, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { Save, Search, ShieldCheck, UserRound, Users } from 'lucide-react';
import firebaseApp from '../lib/firebase';

type ManagedRole = 'none' | 'doctor' | 'admin' | 'ambulance_staff';

interface ManagedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  photoURL: string;
  phoneNumber: string;
  disabled: boolean;
  department: string;
  hospitalName: string;
  role: ManagedRole;
  unsupportedRole: boolean;
  ambulanceId: string;
}

interface OwnerAccessResponse {
  isOwner: boolean;
}

interface ListUsersResponse {
  users: ManagedUser[];
  nextPageToken: string | null;
}

interface ProfileForm {
  displayName: string;
  email: string;
  photoURL: string;
  phoneNumber: string;
  department: string;
  hospitalName: string;
  role: ManagedRole;
  ambulanceId: string;
}

const profileFormFor = (user: ManagedUser): ProfileForm => ({
  displayName: user.displayName,
  email: user.email,
  photoURL: user.photoURL,
  phoneNumber: user.phoneNumber,
  department: user.department,
  hospitalName: user.hospitalName,
  role: user.role,
  ambulanceId: user.ambulanceId,
});

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Unable to complete the user-management request.';

export const UserProfileManager: React.FC = () => {
  const [isCheckingOwner, setIsCheckingOwner] = useState(true);
  const [isOwner, setIsOwner] = useState(false);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<ManagedUser | null>(null);
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [search, setSearch] = useState('');
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const functions = useMemo(() => firebaseApp ? getFunctions(firebaseApp) : null, []);

  useEffect(() => {
    if (!functions) {
      setError('Firebase is not configured for user management.');
      setIsCheckingOwner(false);
      return;
    }

    let active = true;
    const checkAccessAndLoadUsers = async () => {
      try {
        const checkOwner = httpsCallable<Record<string, never>, OwnerAccessResponse>(
          functions,
          'getProfileOwnerAccess',
        );
        const access = await checkOwner({});
        if (!active) return;
        if (!access.data.isOwner) {
          setIsCheckingOwner(false);
          return;
        }

        setIsOwner(true);
        const listUsers = httpsCallable<Record<string, never>, ListUsersResponse>(
          functions,
          'listManagedUsers',
        );
        const result = await listUsers({});
        if (!active) return;
        setUsers(result.data.users);
        setNextPageToken(result.data.nextPageToken);
      } catch (loadError) {
        if (active) setError(errorMessage(loadError));
      } finally {
        if (active) setIsCheckingOwner(false);
      }
    };

    void checkAccessAndLoadUsers();
    return () => {
      active = false;
    };
  }, [functions]);

  const filteredUsers = users.filter((user) => {
    const query = search.trim().toLowerCase();
    return !query || [user.displayName, user.email, user.uid].some((value) =>
      value.toLowerCase().includes(query));
  });

  const selectUser = (user: ManagedUser) => {
    setSelectedUser(user);
    setForm(profileFormFor(user));
    setError(null);
    setSuccess(null);
  };

  const loadMoreUsers = async () => {
    if (!functions || !nextPageToken) return;
    setIsLoadingMore(true);
    setError(null);
    try {
      const listUsers = httpsCallable<{ pageToken: string }, ListUsersResponse>(
        functions,
        'listManagedUsers',
      );
      const result = await listUsers({ pageToken: nextPageToken });
      setUsers((currentUsers) => [...currentUsers, ...result.data.users]);
      setNextPageToken(result.data.nextPageToken);
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setIsLoadingMore(false);
    }
  };

  const saveUser = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!functions || !selectedUser || !form) return;

    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updateUser = httpsCallable<
        { uid: string; changes: Record<string, string | null> },
        ManagedUser
      >(functions, 'updateManagedUser');
      const changes: Record<string, string | null> = {
        displayName: form.displayName,
        email: form.email,
        photoURL: form.photoURL || null,
        phoneNumber: form.phoneNumber || null,
        department: form.department,
        hospitalName: form.hospitalName,
        role: form.role,
      };
      if (form.role === 'ambulance_staff') changes.ambulanceId = form.ambulanceId;

      const result = await updateUser({ uid: selectedUser.uid, changes });
      setSelectedUser(result.data);
      setForm(profileFormFor(result.data));
      setUsers((currentUsers) => currentUsers.map((user) =>
        user.uid === result.data.uid ? result.data : user));
      setSuccess(
        form.email !== selectedUser.email
          ? 'Profile updated. The new email address must be verified by the user.'
          : 'User profile updated.',
      );
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  if (isCheckingOwner || !isOwner) return null;

  return (
    <section className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-400" /> User Profile Management
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Project owners can update account details, roles, and ambulance assignments.
          </p>
        </div>
        <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5" /> Owner access
        </span>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{error}</p>}
      {success && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">{success}</p>}

      <div className="grid gap-5 lg:grid-cols-[minmax(240px,0.8fr)_minmax(0,1.2fr)]">
        <div className="space-y-3">
          <label className="relative block">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, email, or UID"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500"
            />
          </label>

          <div className="max-h-[28rem] space-y-2 overflow-y-auto">
            {filteredUsers.map((user) => (
              <button
                key={user.uid}
                type="button"
                onClick={() => selectUser(user)}
                className={`w-full rounded-lg border p-3 text-left transition-colors ${
                  selectedUser?.uid === user.uid
                    ? 'border-blue-500/60 bg-blue-500/10'
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                  <UserRound className="h-4 w-4 text-slate-400" />
                  {user.displayName || user.email || 'Unnamed account'}
                </span>
                <span className="mt-1 block break-all text-[11px] text-slate-400">{user.email || user.uid}</span>
                <span className="mt-2 block text-[10px] uppercase tracking-wide text-slate-500">
                  {user.unsupportedRole ? 'Unsupported role' : user.role.replaceAll('_', ' ')}
                  {user.role === 'ambulance_staff' && user.ambulanceId ? ` · ${user.ambulanceId}` : ''}
                </span>
              </button>
            ))}
            {filteredUsers.length === 0 && (
              <p className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400">
                No users match this search.
              </p>
            )}
          </div>

          {nextPageToken && (
            <button
              type="button"
              onClick={loadMoreUsers}
              disabled={isLoadingMore}
              className="w-full rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-60"
            >
              {isLoadingMore ? 'Loading users…' : 'Load more users'}
            </button>
          )}
        </div>

        {selectedUser && form ? (
          <form onSubmit={saveUser} className="grid content-start gap-3 sm:grid-cols-2">
            {selectedUser.unsupportedRole && (
              <p className="sm:col-span-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                This account has a role not managed by this screen. Profile edits are disabled to avoid changing its access unexpectedly.
              </p>
            )}
            <label className="space-y-1 text-xs text-slate-400">
              <span>Display name</span>
              <input value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} maxLength={128} required className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-slate-100" />
            </label>
            <label className="space-y-1 text-xs text-slate-400">
              <span>Email</span>
              <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-slate-100" />
            </label>
            <label className="space-y-1 text-xs text-slate-400">
              <span>Photo URL (HTTPS)</span>
              <input type="url" value={form.photoURL} onChange={(event) => setForm({ ...form, photoURL: event.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-slate-100" />
            </label>
            <label className="space-y-1 text-xs text-slate-400">
              <span>Phone (E.164 format)</span>
              <input type="tel" value={form.phoneNumber} onChange={(event) => setForm({ ...form, phoneNumber: event.target.value })} placeholder="+14155552671" className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-slate-100" />
            </label>
            <label className="space-y-1 text-xs text-slate-400">
              <span>Department</span>
              <input value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} maxLength={120} className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-slate-100" />
            </label>
            <label className="space-y-1 text-xs text-slate-400">
              <span>Hospital</span>
              <input value={form.hospitalName} onChange={(event) => setForm({ ...form, hospitalName: event.target.value })} maxLength={120} className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-slate-100" />
            </label>
            <label className="space-y-1 text-xs text-slate-400">
              <span>Role</span>
              <select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as ManagedRole })} className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-slate-100">
                <option value="none">No app role</option>
                <option value="doctor">Doctor</option>
                <option value="admin">Admin</option>
                <option value="ambulance_staff">Ambulance staff</option>
              </select>
            </label>
            {form.role === 'ambulance_staff' && (
              <label className="space-y-1 text-xs text-slate-400">
                <span>Assigned ambulance ID</span>
                <input value={form.ambulanceId} onChange={(event) => setForm({ ...form, ambulanceId: event.target.value })} pattern="[A-Za-z0-9_-]{1,64}" required className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-slate-100" />
              </label>
            )}
            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-500">
                Email status: {selectedUser.emailVerified ? 'verified' : 'not verified'}
              </span>
              <button
                type="submit"
                disabled={isSaving || selectedUser.unsupportedRole}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                <Save className="h-4 w-4" /> {isSaving ? 'Saving…' : 'Save user profile'}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex min-h-48 items-center justify-center rounded-lg border border-dashed border-slate-700 p-6 text-center text-xs text-slate-500">
            Select a user to edit their profile and access assignment.
          </div>
        )}
      </div>
    </section>
  );
};
