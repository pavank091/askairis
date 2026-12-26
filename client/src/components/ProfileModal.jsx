import { Dialog } from "./Dialog.jsx";
import { useEffect, useState } from "react";
import { Check, Loader2, UserCog, X } from "lucide-react";
import { getApiError } from "../api/client.js";

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProfileModal({ open, user, onClose, onSave }) {
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [phone, setPhone] = useState("");
  const [organization, setOrganization] = useState("");
  const [location, setLocation] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    setName(user.name || "");
    setBio(user.profile?.bio || "");
    setPhone(user.profile?.phone || "");
    setOrganization(user.profile?.organization || "");
    setLocation(user.profile?.location || "");
    setError("");
    setSaved(false);
  }, [open, user]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaved(false);
    setSaving(true);
    try {
      await onSave({ name, bio, phone, organization, location });
      setSaved(true);
      setTimeout(() => {
        setSaved(false);
      }, 2000);
    } catch (err) {
      setError(getApiError(err, "Failed to update profile."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog label="Profile" onClose={onClose}>
      <div className="modal-content">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
              <UserCog className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Profile</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Optional details saved to your account
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Close profile"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Account preview */}
        <div className="mb-5 flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.04]">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-sm font-bold text-white">
            {getInitials(name || user?.name)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
              {name || user?.name}
            </p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="profile-name" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Display Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              id="profile-name" value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 dark:border-white/15 dark:bg-white/5 dark:text-white"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-organization" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                College / Organization <span className="text-slate-400">(optional)</span>
              </label>
              <input
                type="text"
                maxLength={120}
                id="profile-organization" value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="NIT Patna"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 dark:border-white/15 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500"
              />
            </div>

            <div>
              <label htmlFor="profile-location" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Location <span className="text-slate-400">(optional)</span>
              </label>
              <input
                type="text"
                maxLength={120}
                id="profile-location" value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Patna, India"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 dark:border-white/15 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="profile-phone" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Phone <span className="text-slate-400">(optional)</span>
            </label>
            <input
              type="text"
              maxLength={30}
              id="profile-phone" value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91-XXXXXXXXXX"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 dark:border-white/15 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500"
            />
          </div>

          <div>
            <label htmlFor="profile-bio" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Bio / Role <span className="text-slate-400">(optional)</span>
            </label>
            <textarea
              rows={2}
              maxLength={240}
              id="profile-bio" value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="B.Tech ECE student building MERN + AI apps"
              className="w-full resize-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 dark:border-white/15 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
              {error}
            </div>
          )}

          {saved && (
            <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
              <Check className="h-3.5 w-3.5" />
              Profile saved!
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
