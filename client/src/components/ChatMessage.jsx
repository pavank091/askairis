import { useState } from "react";
import { Dialog } from "./Dialog.jsx";
import ReactMarkdown from "react-markdown";
import {
  AlertTriangle, BookOpen, Check, ChevronLeft, ChevronRight, Copy, FileText, X,
} from "lucide-react";
import { AirisLogo } from "./AirisLogo.jsx";

function CopyButton({ text }) {
  const [label, setLabel] = useState("Copy");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setLabel("Copied");
    } catch {
      setLabel("Copy failed");
    }
    setTimeout(() => setLabel("Copy"), 1800);
  };

  return (
    <button type="button" className="copy-message" onClick={copy}>
      {label === "Copied" ? <Check size={14} /> : <Copy size={14} />}{label}
    </button>
  );
}

function SourcePanel({ citations, index, onSelect, onClose }) {
  const citation = citations[index];

  return (
    <Dialog className="source-panel" label="Source details" onClose={onClose}>
      <div className="flex h-full flex-col">
        <header>
          <BookOpen size={18} />
          <h2>Sources</h2>
          <button className="icon-button ml-auto" onClick={onClose} aria-label="Close sources">
            <X size={19} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          <div className="flex items-center gap-3">
            <span className="file-mark"><FileText size={19} /></span>
            <div className="min-w-0">
              <h3 className="font-semibold [overflow-wrap:anywhere]">{citation.documentName}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">Page {citation.pageNumber}</p>
            </div>
          </div>
          <h4>Retrieved passage</h4>
          <blockquote>{citation.snippet}</blockquote>
          <details>
            <summary>Retrieval details</summary>
            <p className="mt-2 capitalize">{citation.matchType || "vector"} search</p>
            {citation.score > 0 && <p>Retrieval score {Number(citation.score).toFixed(3)}</p>}
            <p className="mt-2">The score measures the search match. It doesn’t verify the answer.</p>
          </details>
          {citations.length > 1 && (
            <>
              <h4>All sources</h4>
              {citations.map((item, i) => (
                <button key={i} className="source-option" aria-pressed={index === i}
                  onClick={() => onSelect(i)}>
                  <FileText size={16} />
                  <span className="truncate">{item.documentName}</span>
                  <span className="ml-auto shrink-0">p. {item.pageNumber}</span>
                </button>
              ))}
            </>
          )}
        </div>
        {citations.length > 1 && (
          <footer>
            <button className="icon-button" aria-label="Previous source" disabled={index === 0}
              onClick={() => onSelect(index - 1)}><ChevronLeft size={18} /></button>
            <span aria-live="polite">{index + 1} of {citations.length}</span>
            <button className="icon-button" aria-label="Next source" disabled={index === citations.length - 1}
              onClick={() => onSelect(index + 1)}><ChevronRight size={18} /></button>
          </footer>
        )}
      </div>
    </Dialog>
  );
}

function Sources({ citations, shared }) {
  const [selected, setSelected] = useState(null);
  if (!citations?.length) return null;

  return (
    <div className="sources">
      <span><BookOpen size={15} />Sources</span>
      {citations.map(({ documentName, pageNumber }, i) => {
        const label = `${documentName} · p. ${pageNumber}`;
        const content = <><FileText size={13} /><span className="truncate">{documentName}</span> · p. {pageNumber}</>;
        return shared ? (
          <span key={i} className="source-chip" title={label}>{content}</span>
        ) : (
          <button type="button" key={i} className="source-chip" title={label}
            aria-haspopup="dialog" onClick={() => setSelected(i)}>{content}</button>
        );
      })}
      {selected != null && citations[selected] && (
        <SourcePanel citations={citations} index={selected} onSelect={setSelected}
          onClose={() => setSelected(null)} />
      )}
    </div>
  );
}

export function ChatMessage({ message, streamStatus, shared = false }) {
  const { role, content, streaming, insufficientContext, citations, createdAt } = message;
  if (role === "user") {
    return (
      <article className="question animate-msg-in">
        <p>{content}</p>
        {!shared && <CopyButton text={content} />}
      </article>
    );
  }

  return (
    <article className="answer animate-msg-in">
      <div className="answer-brand">
        <AirisLogo bare className={streaming ? "animate-pulse" : ""} />
        Airis
        {createdAt && <time dateTime={createdAt}>
          {new Date(createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
        </time>}
      </div>
      {insufficientContext && (
        <div className="mb-3 flex items-center gap-2 text-sm text-amber-700 dark:text-amber-300">
          <AlertTriangle size={16} />No supporting passage found
        </div>
      )}
      {streaming && !content ? (
        <span className="text-sm text-slate-500 dark:text-slate-400" role="status">
          {streamStatus || "Reading your PDFs…"}
        </span>
      ) : (
        <div className={`rag-markdown ${streaming ? "stream-caret" : ""}`}>
          <ReactMarkdown>{content}</ReactMarkdown>
        </div>
      )}
      {!streaming && !insufficientContext && <Sources citations={citations} shared={shared} />}
      {!shared && !streaming && content && <CopyButton text={content} />}
    </article>
  );
}
