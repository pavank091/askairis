import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChatMessage } from "../components/ChatMessage.jsx";
import {
  ArrowLeft,
  Loader2,
  Share2,
} from "lucide-react";
import { api, getApiError } from "../api/client.js";
import { ThemeToggle } from "../components/ThemeToggle.jsx";
import { AirisLogo } from "../components/AirisLogo.jsx";

export function SharedChatPage() {
  const { shareId } = useParams();
  const [conversation, setConversation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");

    api
      .get(`/chat/shared/${shareId}`)
      .then((res) => {
        if (!cancelled) setConversation(res.data.conversation);
      })
      .catch((err) => {
        if (!cancelled) setError(getApiError(err, "This shared chat is unavailable."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [shareId]);

  return (
    <div className="shared-page min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-white/10 dark:bg-[#0B0F19]/85">
        <div className="mx-auto flex max-w-[840px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <AirisLogo size="sm" bare />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {conversation?.title || "Shared Chat"}
              </p>
              <p className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <Share2 className="h-3 w-3" />
                Read-only shared snapshot · Airis
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:text-indigo-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-indigo-400/50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Open app
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[840px] px-4 py-8 sm:px-6">
        {loading && (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
            Loading shared conversation...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
            {error}
          </div>
        )}

        {!loading && !error && conversation && (
          <div className="thread">
            {conversation.messages.map((msg, idx) => (
              <ChatMessage key={msg._id || idx} message={msg} shared />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
