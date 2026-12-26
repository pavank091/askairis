import { Dialog } from "./Dialog.jsx";
import { useEffect, useState } from "react";
import { CheckSquare, FolderPlus, Loader2, Square, X } from "lucide-react";
import { getApiError } from "../api/client.js";

const COLOR_OPTIONS = [
  { key: "indigo", swatch: "bg-indigo-500", softBg: "bg-indigo-500/15", iconText: "text-indigo-600 dark:text-indigo-300" },
  { key: "violet", swatch: "bg-violet-500", softBg: "bg-violet-500/15", iconText: "text-violet-600 dark:text-violet-300" },
  { key: "sky", swatch: "bg-sky-500", softBg: "bg-sky-500/15", iconText: "text-sky-600 dark:text-sky-300" },
  { key: "emerald", swatch: "bg-emerald-500", softBg: "bg-emerald-500/15", iconText: "text-emerald-600 dark:text-emerald-300" },
  { key: "amber", swatch: "bg-amber-500", softBg: "bg-amber-500/15", iconText: "text-amber-600 dark:text-amber-300" },
  { key: "rose", swatch: "bg-rose-500", softBg: "bg-rose-500/15", iconText: "text-rose-600 dark:text-rose-300" },
  { key: "slate", swatch: "bg-slate-500", softBg: "bg-slate-500/15", iconText: "text-slate-600 dark:text-slate-300" },
];

export function getProjectColorDot(color) {
  return COLOR_OPTIONS.find((c) => c.key === color)?.swatch || "bg-indigo-500";
}

export function getProjectColorMeta(color) {
  return COLOR_OPTIONS.find((c) => c.key === color) || COLOR_OPTIONS[0];
}

export function ProjectModal({ open, initialProject, documents = [], onClose, onSave }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState("indigo");
  const [documentIds, setDocumentIds] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const readyDocs = documents.filter((d) => d.status === "ready");
  const isEditing = Boolean(initialProject?._id);

  useEffect(() => {
    if (!open) return;
    setName(initialProject?.name || "");
    setColor(initialProject?.color || "indigo");
    setDocumentIds((initialProject?.documentIds || []).map(String));
    setError("");
  }, [open, initialProject]);

  if (!open) return null;

  const toggleDoc = (id) => {
    setDocumentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError("");
    setSaving(true);
    try {
      await onSave({
        id: initialProject?._id || null,
        name: name.trim(),
        color,
        documentIds,
      });
      onClose();
    } catch (err) {
      setError(getApiError(err, "Could not save project."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog label="Project" onClose={onClose}>
      <div className="modal-content">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
              <FolderPlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {isEditing ? "Edit Project" : "New Project"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Group related chats & optional default PDFs
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close project"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="project-name" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Project Name
            </label>
            <input
              type="text"
              required
              autoFocus
              maxLength={60}
              id="project-name" value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Placements, Semester 6, Research"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 dark:border-white/15 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Color Tag
            </label>
            <div className="flex items-center gap-2">
              {COLOR_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  aria-pressed={color === opt.key}
                  type="button"
                  onClick={() => setColor(opt.key)}
                  className={`h-6 w-6 rounded-full ${opt.swatch} transition ${
                    color === opt.key
                      ? "scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-[#121826]"
                      : "opacity-75 hover:opacity-100"
                  }`}
                  aria-label={`Color ${opt.key}`}
                />
              ))}
            </div>
          </div>

          {readyDocs.length > 0 && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Default PDFs <span className="text-slate-400">(optional)</span>
              </label>
              <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-white/10 dark:bg-white/[0.02]">
                {readyDocs.map((doc) => {
                  const checked = documentIds.includes(doc._id);
                  return (
                    <button
                      key={doc._id}
                      aria-pressed={checked}
                      type="button"
                      onClick={() => toggleDoc(doc._id)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                        checked
                          ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200"
                          : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      ) : (
                        <Square className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      <span className="truncate">{doc.originalName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isEditing ? "Save Project" : "Create Project"}
            </button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
