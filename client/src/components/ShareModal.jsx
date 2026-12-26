import { Dialog } from "./Dialog.jsx";
import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Loader2, Share2, Trash2, X } from "lucide-react";

export function ShareModal({ open, conversation, shareUrl, loading, onClose, onRevoke }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [open, shareUrl]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <Dialog label="Share link" onClose={onClose}>
      <div className="modal-content">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
              <Share2 className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Share link
              </h3>
              <p className="truncate max-w-[min(45vw,240px)] text-xs text-slate-500 dark:text-slate-400">
                {conversation?.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close share link"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Anyone with this link can read the title and messages saved at the time of sharing.
          Citation labels hide PDF names and excerpts. Later messages stay private.
          To share an updated copy, revoke this link and create a new one.
        </p>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
            Generating share link...
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5 pl-3 dark:border-white/10 dark:bg-white/[0.04]">
              <input
                type="text"
                aria-label="Share link"
                readOnly
                value={shareUrl || ""}
                className="min-w-0 flex-1 bg-transparent text-xs text-slate-700 focus:outline-none dark:text-slate-200"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:from-indigo-500 hover:to-violet-500"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={onRevoke}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Revoke link
              </button>
              <a
                href={shareUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
              >
                Open preview
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
