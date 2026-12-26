import { useEffect, useRef, useState } from "react";
import {
  ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronDown, ChevronRight,
  CloudUpload, FileText, Folder, Hash, Layers, ListChecks, Loader2,
  MessagesSquare, PanelLeftOpen, Paperclip, Square, Upload, X,
} from "lucide-react";
import { ThemeToggle } from "./ThemeToggle.jsx";
import { getProjectColorDot } from "./ProjectModal.jsx";
import { Horizon } from "./Horizon.jsx";
import { ChatMessage } from "./ChatMessage.jsx";

const STARTER_PROMPTS = [
  {
    icon: FileText, title: "Summarize",
    description: "Get the main points with page references",
    prompt: "Summarize the main points of these documents with page numbers.",
  },
  {
    icon: ListChecks, title: "Find key terms",
    description: "Explain important terms and definitions",
    prompt: "What are the key terms, rules, or definitions mentioned?",
  },
  {
    icon: Hash, title: "Extract data",
    description: "Pull out numbers, dates and limits",
    prompt: "List important numbers, dates, IDs and limits from the documents.",
  },
];

function SourcePicker({ readyDocs, selectedDocIds, onToggleDoc, onClearSelectedDocs }) {
  const [open, setOpen] = useState(false);
  const container = useRef(null);
  const trigger = useRef(null);
  const selected = readyDocs.filter((doc) => selectedDocIds.includes(doc._id));
  const label = selected.length === 0 ? `All PDFs (${readyDocs.length})`
    : selected.length === 1 ? selected[0].originalName : `${selected.length} PDFs selected`;

  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (!container.current?.contains(e.target)) setOpen(false);
    };
    const escape = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="picker" ref={container}>
      <button type="button" ref={trigger} className="picker-trigger" aria-expanded={open}
        title={label} onClick={() => setOpen(!open)}>
        <Layers size={15} /><span className="truncate">{label}</span><ChevronDown size={14} />
      </button>
      {open && (
        <div className="scope-menu" role="group" aria-label="Choose PDFs">
          <div className="mb-1 flex items-center justify-between pl-2 text-sm font-semibold">
            Search in
            <button type="button" className="icon-button" aria-label="Close PDF picker"
              onClick={() => setOpen(false)}><X size={16} /></button>
          </div>
          <button type="button" className="source-option" aria-pressed={!selected.length}
            onClick={onClearSelectedDocs}>
            <Layers size={16} />All ready PDFs
            {!selected.length && <Check className="ml-auto" size={16} />}
          </button>
          {readyDocs.map((doc) => (
            <button type="button" className="source-option" key={doc._id} title={doc.originalName}
              aria-pressed={selectedDocIds.includes(doc._id)} onClick={() => onToggleDoc(doc._id)}>
              <FileText size={16} /><span className="truncate">{doc.originalName}</span>
              {selectedDocIds.includes(doc._id) && <Check className="ml-auto" size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ChatWindow({
  messages, sending, streamStatus, error, notice, usage, readyDocs,
  selectedDocIds, onToggleDoc, onClearSelectedDocs, conversationTitle,
  activeProject, sidebarOpen, onToggleSidebar, onSendMessage, onStopStreaming,
  onOpenMobileSidebar, onUpload, uploading, processing, uploadError, uploadNotice,
  onClearUploadFeedback,
}) {
  const [input, setInput] = useState("");
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const scrollRef = useRef(null);
  const textareaRef = useRef(null);
  const empty = messages.length === 0;
  const ready = readyDocs.length > 0;
  const busy = uploading || processing;
  const qRemaining = usage?.dailyQuestionLimit != null
    ? Math.max(0, usage.dailyQuestionLimit - (usage.questionsUsedToday || 0)) : null;

  useEffect(() => {
    const el = scrollRef.current;
    if (!showScrollBtn && el) el.scrollTop = el.scrollHeight;
  }, [messages, sending, showScrollBtn]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input, ready, empty]);

  const handleScroll = () => {
    const el = scrollRef.current;
    setShowScrollBtn(el.scrollHeight - el.scrollTop - el.clientHeight > 180);
  };

  const submit = () => {
    const trimmed = input.trim();
    if (!trimmed || sending || !ready) return;
    setInput("");
    setShowScrollBtn(false);
    onSendMessage(trimmed);
  };

  return (
    <main className="chat-main">
      <header className="chat-bar">
        <button type="button" onClick={onOpenMobileSidebar} className="icon-button lg:hidden"
          aria-label="Open sidebar"><PanelLeftOpen size={19} /></button>
        {!sidebarOpen && (
          <button type="button" onClick={onToggleSidebar} className="icon-button hidden lg:inline-flex"
            aria-label="Open sidebar"><PanelLeftOpen size={19} /></button>
        )}
        <div className="crumb">
          {activeProject ? (
            <>
              <span className={`h-2 w-2 shrink-0 rounded-full ${getProjectColorDot(activeProject.color)}`} />
              <Folder size={16} />
              <span className="truncate">{activeProject.name}</span>
            </>
          ) : <><MessagesSquare size={17} />Chats</>}
          <ChevronRight size={14} />
        </div>
        <h2 className="min-w-0 truncate text-sm font-semibold" title={conversationTitle}>
          {conversationTitle || "New chat"}
        </h2>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
          <ThemeToggle />
          <button className="bar-upload" type="button" onClick={onUpload} disabled={uploading}
            aria-label="Upload PDF">
            {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
            <span>{uploading ? "Uploading…" : "Upload PDF"}</span>
          </button>
        </div>
      </header>

      <div className={empty ? "start-view" : "conversation-view"}>
        {empty ? (
          <div className="welcome">
            <Horizon />
            <h1>{ready ? <>What can I help you <em>find?</em></> : <>Chat with your <em>PDFs</em></>}</h1>
            <p>{ready ? "Ask a question and check the cited pages in your documents."
              : "Upload a document to ask questions, get summaries and explore sources."}</p>
          </div>
        ) : (
          <div className="message-scroll" ref={scrollRef} onScroll={handleScroll}>
            <div className="thread">
              {messages.map((msg, i) => (
                <ChatMessage key={msg._id || i} message={msg} streamStatus={streamStatus} />
              ))}
            </div>
          </div>
        )}

        <div className="dock">
          {!empty && showScrollBtn && (
            <button type="button" className="jump-down icon-button" title="Latest message"
              aria-label="Latest message" onClick={() => setShowScrollBtn(false)}>
              <ArrowDown size={17} />
            </button>
          )}
          {(notice || error) && (
            <div className={`feedback ${error ? "problem" : ""}`} role="status">{error || notice}</div>
          )}
          {(uploadError || uploadNotice || (busy && ready)) && (
            <div className={`feedback ${uploadError ? "problem" : ""}`} role="status">
              {busy && <Loader2 size={15} className="animate-spin" />}
              {uploadError || uploadNotice || (uploading ? "Uploading…" : "Processing PDFs…")}
              {(uploadError || uploadNotice) && (
                <button type="button" onClick={onClearUploadFeedback} className="ml-auto"
                  aria-label="Dismiss notification"><X size={16} /></button>
              )}
            </div>
          )}

          {ready ? (
            <div className="composer">
              <textarea ref={textareaRef} rows={1} value={input}
                aria-label="Ask Airis" placeholder="Ask anything about your PDFs…"
                onChange={(e) => setInput(e.target.value)} disabled={sending}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submit();
                  }
                }}
              />
              <div className="composer-tools">
                <button type="button" className="icon-button" onClick={onUpload} disabled={uploading}
                  aria-label="Attach PDFs" title="Attach PDFs"><Paperclip size={18} /></button>
                <SourcePicker readyDocs={readyDocs} selectedDocIds={selectedDocIds}
                  onToggleDoc={onToggleDoc} onClearSelectedDocs={onClearSelectedDocs} />
                {sending ? (
                  <button type="button" onClick={onStopStreaming} className="send stop"
                    aria-label="Stop generating"><Square size={15} fill="currentColor" /></button>
                ) : (
                  <button type="button" onClick={submit} disabled={!input.trim()} className="send"
                    aria-label="Send message"><ArrowUp size={21} strokeWidth={2.4} /></button>
                )}
              </div>
            </div>
          ) : (
            <button type="button" className="dropzone" onClick={onUpload} disabled={uploading}>
              {busy ? <Loader2 size={28} className="animate-spin" /> : <CloudUpload size={30} />}
              <strong>{uploading ? "Uploading…" : processing ? "Reading your PDFs…" :
                <>Drop PDFs here or <span>browse files</span></>}</strong>
              <small>{processing ? "Chat will be available when a PDF is ready." : "Up to 5 PDFs at once · 10 MB and 100 pages each"}</small>
            </button>
          )}
          {empty && ready && (
            <div className="starters">
              {STARTER_PROMPTS.map(({ icon: Icon, title, prompt, description }) => (
                <button type="button" key={title} disabled={sending} onClick={() => {
                  setInput(prompt);
                  textareaRef.current?.focus();
                }}>
                  <span><Icon size={18} /><ArrowUpRight size={16} /></span>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </button>
              ))}
            </div>
          )}
          {ready && (!empty || (qRemaining !== null && qRemaining <= 10)) && (
            <div className="composer-note">
              {!empty && <span>Check important details against the cited pages.</span>}
              {qRemaining !== null && qRemaining <= 10 &&
                <strong>{qRemaining} questions left today</strong>}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
