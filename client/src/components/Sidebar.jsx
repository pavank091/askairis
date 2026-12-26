import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Copy,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Loader2,
  LogOut,
  MessageSquare,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Pin,
  PinOff,
  RotateCcw,
  Search,
  Share2,
  Square,
  SquarePen,
  Sun,
  Trash2,
  Plus,
  UserCog,
  UserPlus,
  X,
} from "lucide-react";
import { useTheme } from "../context/ThemeContext.jsx";
import { getProjectColorDot, getProjectColorMeta } from "./ProjectModal.jsx";
import { AirisLogo } from "./AirisLogo.jsx";

function formatBytes(bytes) {
  if (!bytes) return "0 KB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function DocumentRow({ doc, selected, onToggle, onDelete, onRetry }) {
  const ready = doc.status === "ready";
  const failed = doc.status === "failed";
  return (
    <li className="file-row group">
      <button type="button" className="file-select" onClick={onToggle}
        disabled={!ready} aria-pressed={selected}
        title={`${doc.originalName} · ${formatBytes(doc.sizeBytes)} · ${doc.chunkCount || 0} chunks`}>
        <span className="file-mark"><FileText size={17} /></span>
        <span className="min-w-0">
          <span className="block truncate">{doc.originalName}</span>
          <span className="file-info">
            {ready ? (
              <><span className="status-dot" />Ready · {doc.pageCount} {doc.pageCount === 1 ? "page" : "pages"}</>
            ) : failed ? (
              <span className="flex items-center gap-1 text-rose-500"><AlertCircle size={12} />Failed</span>
            ) : (
              <><Loader2 size={12} className="animate-spin shrink-0" />
                <span className="truncate" title={doc.statusMessage}>
                  {doc.statusMessage || (doc.status === "pending" ? "Queued" : "Processing")}
                </span></>
            )}
          </span>
        </span>
        {ready && (selected ? <CheckSquare size={15} className="ml-auto text-indigo-500 dark:text-indigo-300" />
          : <Square size={15} className="ml-auto text-slate-400 dark:text-slate-500" />)}
      </button>
      {failed && <button className="icon-button" onClick={onRetry} aria-label="Retry PDF" title="Retry">
        <RotateCcw size={15} />
      </button>}
      <button className="icon-button row-action" onClick={onDelete} title="Delete PDF"
        aria-label={`Delete ${doc.originalName}`}><Trash2 size={14} /></button>
    </li>
  );
}

function ChatRow({
  conv,
  isActive,
  projects,
  activeProjectId,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onSelect,
  onRename,
  onPin,
  onShare,
  onCopy,
  onAssignProject,
  onOpenNewProject,
  onDelete,
}) {
  const [renaming, setRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState(conv.title);
  const [showProjectList, setShowProjectList] = useState(false);
  const inputRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (renaming) {
      setDraftTitle(conv.title);
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 10);
    }
  }, [renaming, conv.title]);

  useEffect(() => {
    if (!menuOpen) setShowProjectList(false);
    else menuRef.current?.scrollIntoView({ block: "nearest" });
  }, [menuOpen, showProjectList]);

  const commitRename = async () => {
    const trimmed = draftTitle.trim();
    setRenaming(false);
    if (!trimmed || trimmed === conv.title) return;
    await onRename(conv._id, trimmed);
  };

  const assignedProject = conv.projectId
    ? projects.find((p) => String(p._id) === String(conv.projectId))
    : null;

  return (
    <li className="group relative">
      {renaming ? (
        <div className="flex items-center gap-1 rounded-xl border border-indigo-400 bg-white px-2 py-1.5 shadow-xs dark:bg-[#172033]">
          <input
            ref={inputRef}
            type="text"
            maxLength={120}
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitRename();
              } else if (e.key === "Escape") {
                setRenaming(false);
                setDraftTitle(conv.title);
              }
            }}
            className="min-w-0 flex-1 bg-transparent text-xs text-slate-900 focus:outline-none dark:text-white"
          />
        </div>
      ) : (
        <div
          className={`flex items-center rounded-xl transition ${
            isActive
              ? "bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-400/25"
              : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.06]"
          }`}
        >
          <button
            type="button"
            onClick={() => onSelect(conv._id)}
            title={conv.title} aria-current={isActive ? "page" : undefined}
            className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2.5 text-left text-[13px]"
          >
            {conv.isPinned ? (
              <Pin className="h-3.5 w-3.5 shrink-0 text-indigo-500 dark:text-indigo-400" />
            ) : (
              <MessageSquare
                className={`h-3.5 w-3.5 shrink-0 ${
                  isActive
                    ? "text-indigo-600 dark:text-indigo-400"
                    : "text-slate-400 dark:text-slate-500"
                }`}
              />
            )}
            <span className="truncate font-medium">{conv.title}</span>
            {conv.shareId && (
              <Share2
                className="h-3 w-3 shrink-0 text-sky-500 dark:text-sky-400"
                title="Shared link active"
              />
            )}
            {!activeProjectId && assignedProject && (
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${getProjectColorDot(
                  assignedProject.color
                )}`}
                title={`Project: ${assignedProject.name}`}
              />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMenu(conv._id);
            }}
            className={`mr-1 rounded-lg p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white ${
              menuOpen ? "opacity-100" : "row-action"
            }`}
            aria-expanded={menuOpen}
            aria-label="Chat options"
            title="More options"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Conversation actions */}
      {menuOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          ref={menuRef}
          className="absolute right-0 top-full z-50 mt-1 w-52 max-w-full rounded-xl border border-slate-200 bg-white p-1.5 text-xs shadow-xl dark:border-white/15 dark:bg-[#161D2F]"
        >
          <button
            type="button"
            onClick={() => {
              onCloseMenu();
              onShare(conv);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <Share2 className="h-3.5 w-3.5 text-slate-400" />
            Share
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseMenu();
              onPin(conv._id, !conv.isPinned);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
          >
            {conv.isPinned ? (
              <>
                <PinOff className="h-3.5 w-3.5 text-slate-400" />
                Unpin chat
              </>
            ) : (
              <>
                <Pin className="h-3.5 w-3.5 text-slate-400" />
                Pin chat
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseMenu();
              setRenaming(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <Pencil className="h-3.5 w-3.5 text-slate-400" />
            Rename
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseMenu();
              onCopy(conv);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <Copy className="h-3.5 w-3.5 text-slate-400" />
            Copy chat
          </button>

          <div>
            <button
              type="button"
              onClick={() => setShowProjectList((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
            >
              <span className="flex items-center gap-2.5">
                <FolderInput className="h-3.5 w-3.5 text-slate-400" />
                Add to project
              </span>
              <ChevronRight
                className={`h-3.5 w-3.5 text-slate-400 transition ${
                  showProjectList ? "rotate-90" : ""
                }`}
              />
            </button>

            {showProjectList && (
              <div className="my-1 ml-2 space-y-0.5 border-l border-slate-200 pl-2 dark:border-white/10">
                {projects.map((p) => {
                  const selected = String(conv.projectId || "") === String(p._id);
                  return (
                    <button
                      key={p._id}
                      type="button"
                      onClick={() => {
                        onCloseMenu();
                        onAssignProject(conv._id, selected ? null : p._id);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${getProjectColorDot(p.color)}`}
                        />
                        <span className="truncate">{p.name}</span>
                      </span>
                      {selected && <Check className="h-3 w-3 shrink-0 text-indigo-500" />}
                    </button>
                  );
                })}
                {conv.projectId && (
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMenu();
                      onAssignProject(conv._id, null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] text-amber-600 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-500/10"
                  >
                    <X className="h-3 w-3" />
                    Remove from project
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onCloseMenu();
                    onOpenNewProject();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/10"
                >
                  <FolderPlus className="h-3 w-3" />
                  New project
                </button>
              </div>
            )}
          </div>

          <div className="my-1 border-t border-slate-100 dark:border-white/10" />

          <button
            type="button"
            onClick={() => {
              onCloseMenu();
              onDelete(conv._id);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      )}
    </li>
  );
}

export function Sidebar({
  user,
  usage,
  accounts,
  canAddAccount,
  onSwitchAccount,
  onRemoveAccount,
  onOpenProfile,
  documents,
  selectedDocIds,
  onToggleDoc,
  onSelectAllReady,
  onClearSelectedDocs,
  onUpload,
  onRetryDoc,
  uploading,
  onDeleteDoc,
  projects,
  activeProjectId,
  onSelectProject,
  onNewProject,
  onEditProject,
  onDeleteProject,
  searchQuery,
  onSearchChange,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onPinConversation,
  onShareConversation,
  onCopyConversation,
  onAssignProject,
  onDeleteConversation,
  onLogout,
  desktopOpen,
  onToggleDesktop,
  mobileOpen,
  onCloseMobile,
}) {
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const searchRef = useRef(null);
  const retryInputRef = useRef(null);
  const retryDocIdRef = useRef(null);
  const menuContainerRef = useRef(null);


  const [libraryExpanded, setLibraryExpanded] = useState(true);
  const [projectsExpanded, setProjectsExpanded] = useState(true);
  const [pinnedExpanded, setPinnedExpanded] = useState(true);
  const [recentsExpanded, setRecentsExpanded] = useState(true);
  const [openChatMenuId, setOpenChatMenuId] = useState(null);
  const [openProjectMenuId, setOpenProjectMenuId] = useState(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [switchError, setSwitchError] = useState("");

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target)) {
        setOpenChatMenuId(null);
        setOpenProjectMenuId(null);
        setProfileMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        setOpenChatMenuId(null);
        setOpenProjectMenuId(null);
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener("click", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("click", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const readyDocs = documents.filter((d) => d.status === "ready");
  const allReadySelected =
    readyDocs.length > 0 && readyDocs.every((d) => selectedDocIds.includes(d._id));

  const pinnedChats = conversations.filter((c) => c.isPinned);
  const recentChats = conversations.filter((c) => !c.isPinned);

  const maxDocs = usage?.maxDocsPerUser ?? 15;
  const activeDocs = usage?.docCount ?? documents.filter((d) => d.status !== "failed").length;
  const qUsed = usage?.questionsUsedToday ?? 0;
  const qLimit = usage?.dailyQuestionLimit ?? 50;
  const qPercent = Math.min(100, Math.round((qUsed / Math.max(1, qLimit)) * 100));

  useEffect(() => {
    const handleSearch = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "k") return;
      if (!searchRef.current || getComputedStyle(searchRef.current).visibility !== "visible") return;
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      searchRef.current.focus();
      searchRef.current.select();
    };
    window.addEventListener("keydown", handleSearch);
    return () => window.removeEventListener("keydown", handleSearch);
  }, []);

  const handleRetryFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    const failedId = retryDocIdRef.current;
    retryDocIdRef.current = null;
    if (files.length > 0 && failedId) onRetryDoc(failedId, files[0]);
    e.target.value = "";
  };

  const handleSwitchClick = async (accId) => {
    setSwitchError("");
    try {
      await onSwitchAccount(accId);
      setProfileMenuOpen(false);
    } catch (err) {
      setSwitchError(err.message || "Could not switch account.");
    }
  };

  return (
    <aside
      ref={menuContainerRef}
      className={`sidebar ${mobileOpen ? "mobile-open" : ""} ${desktopOpen ? "desktop-open" : ""}`}
    >
      <div className="sidebar-inner">
        <input
          ref={retryInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={handleRetryFileChange}
        />

        <div className="sidebar-brand">
          <AirisLogo bare />
          <h1>Airis</h1>
          <button type="button" className="icon-button ml-auto"
            onClick={mobileOpen ? onCloseMobile : onToggleDesktop}
            aria-label="Close sidebar" title="Close sidebar">
            <PanelLeftClose size={18} />
          </button>
        </div>

        <div className="space-y-2 px-4">
          <button type="button" onClick={onNewChat} className="primary-action w-full">
            <SquarePen size={16} />New chat
          </button>
          <div className="search-bar">
            <Search size={16} />
            <input ref={searchRef} type="text" value={searchQuery} aria-label="Search chats"
              onChange={(e) => onSearchChange(e.target.value)} placeholder="Search chats" />
            {searchQuery ? (
              <button type="button" onClick={() => onSearchChange("")} aria-label="Clear search">
                <X size={15} />
              </button>
            ) : <kbd className="hidden lg:inline">Ctrl K</kbd>}
          </div>
        </div>
        <div className="sidebar-scroll">
          <section>
            <div className="flex items-center justify-between px-1">
              <button type="button" className="section-label" aria-expanded={libraryExpanded}
                onClick={() => setLibraryExpanded((prev) => !prev)}>
                {libraryExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                Library <span className="tabular-nums font-normal">{activeDocs}/{maxDocs}</span>
              </button>
              <button type="button" onClick={onUpload} disabled={uploading}
                className="icon-button" title="Add PDFs" aria-label="Add PDFs">
                {uploading ? <Loader2 size={15} className="animate-spin" /> : <Plus size={16} />}
              </button>
            </div>
            {libraryExpanded && (
              <>
                {documents.length === 0 ? (
                  <button type="button" onClick={onUpload} disabled={uploading} className="library-upload">
                    <FileText size={16} />{uploading ? "Uploading…" : "Add a PDF"}
                  </button>
                ) : (
                  <ul className="mt-1">
                    {documents.map((doc) => (
                      <DocumentRow key={doc._id} doc={doc}
                        selected={selectedDocIds.includes(doc._id)}
                        onToggle={() => onToggleDoc(doc._id)}
                        onDelete={() => onDeleteDoc(doc._id, doc.originalName)}
                        onRetry={() => {
                          retryDocIdRef.current = doc._id;
                          retryInputRef.current?.click();
                        }} />
                    ))}
                  </ul>
                )}
                {readyDocs.length > 1 && (
                  <div className="flex justify-between px-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>{selectedDocIds.length ? `${selectedDocIds.length} selected` : "Using all ready PDFs"}</span>
                    <button onClick={allReadySelected ? onClearSelectedDocs : onSelectAllReady}
                      className="text-indigo-600 dark:text-indigo-300">
                      {allReadySelected ? "Clear" : "Select all"}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Projects */}
          <section>
            <div className="mb-1 flex items-center justify-between px-1">
              <button
                type="button"
                aria-expanded={projectsExpanded}
                onClick={() => setProjectsExpanded((prev) => !prev)}
                className="section-label"
              >
                {projectsExpanded ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
                Projects
              </button>
              <button
                type="button"
                onClick={onNewProject}
                className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-white/10 dark:hover:text-indigo-300"
                title="New project"
                aria-label="New project"
              >
                <Plus size={16} />
              </button>
            </div>

            {projectsExpanded && (
              <div className="space-y-0.5">
                {projects.length === 0 ? (
                  <button
                    type="button"
                    onClick={onNewProject}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-[13px] text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    New project
                  </button>
                ) : (
                  <>
                    {activeProjectId && (
                      <button
                        type="button"
                        onClick={() => onSelectProject(null)}
                        className="mb-1 flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/10"
                      >
                        <X className="h-3 w-3" />
                        Show all chats
                      </button>
                    )}
                    <ul className="space-y-0.5">
                      {projects.map((proj) => {
                        const isSelected = String(activeProjectId) === String(proj._id);
                        const projMenuOpen = openProjectMenuId === proj._id;
                        return (
                          <li key={proj._id} className="group relative">
                            <div
                              className={`flex items-center rounded-xl transition ${
                                isSelected
                                  ? "bg-slate-100 font-medium text-slate-900 dark:bg-white/10 dark:text-white"
                                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onSelectProject(isSelected ? null : proj._id)}
                                className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-left text-xs"
                              >
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                                    getProjectColorMeta(proj.color).softBg
                                  }`}
                                >
                                  <Folder
                                    className={`h-3.5 w-3.5 ${
                                      getProjectColorMeta(proj.color).iconText
                                    }`}
                                  />
                                </span>
                                <span className="truncate flex-1">{proj.name}</span>
                                <span className="text-[10px] text-slate-400">
                                  {proj.chatCount || 0}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenChatMenuId(null);
                                  setOpenProjectMenuId(projMenuOpen ? null : proj._id);
                                }}
                                aria-label="Project options"
                                className={`mr-1 rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white ${
                                  projMenuOpen ? "opacity-100" : "row-action"
                                }`}
                              >
                                <MoreHorizontal className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            {projMenuOpen && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-full z-50 mt-1 w-36 rounded-xl border border-slate-200 bg-white p-1 text-xs shadow-xl dark:border-white/15 dark:bg-[#161D2F]"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenProjectMenuId(null);
                                    onEditProject(proj);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                                >
                                  <Pencil className="h-3.5 w-3.5 text-slate-400" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenProjectMenuId(null);
                                    onDeleteProject(proj);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
              </div>
            )}
          </section>

          {/* Pinned Chats Section (collapsible, no logo) */}
          {pinnedChats.length > 0 && (
            <section>
              <div className="mb-1.5 flex items-center justify-between px-1">
                <button
                  type="button"
                  aria-expanded={pinnedExpanded}
                  onClick={() => setPinnedExpanded((prev) => !prev)}
                  className="section-label"
                >
                  {pinnedExpanded ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronRight className="h-3 w-3" />
                  )}
                  Pinned
                </button>
              </div>
              {pinnedExpanded && (
                <ul className="space-y-0.5">
                  {pinnedChats.map((conv) => (
                    <ChatRow
                      key={conv._id}
                      conv={conv}
                      isActive={conv._id === activeConversationId}
                      projects={projects}
                      activeProjectId={activeProjectId}
                      menuOpen={openChatMenuId === conv._id}
                      onToggleMenu={(id) => {
                        setOpenProjectMenuId(null);
                        setProfileMenuOpen(false);
                        setOpenChatMenuId(openChatMenuId === id ? null : id);
                      }}
                      onCloseMenu={() => setOpenChatMenuId(null)}
                      onSelect={onSelectConversation}
                      onRename={onRenameConversation}
                      onPin={onPinConversation}
                      onShare={onShareConversation}
                      onCopy={onCopyConversation}
                      onAssignProject={onAssignProject}
                      onOpenNewProject={onNewProject}
                      onDelete={onDeleteConversation}
                    />
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Recents Section (collapsible) */}
          <section>
            <div className="mb-1.5 flex items-center justify-between px-1">
              <button
                type="button"
                aria-expanded={recentsExpanded}
                onClick={() => setRecentsExpanded((prev) => !prev)}
                className="section-label"
              >
                {recentsExpanded ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
                {activeProjectId ? "Project chats" : "Recent chats"}
              </button>
            </div>

            {recentsExpanded &&
              (recentChats.length === 0 ? (
                <p className="px-2 py-1 text-xs text-slate-500 dark:text-slate-400">
                  {searchQuery
                    ? `No chats matching "${searchQuery}".`
                    : pinnedChats.length > 0
                    ? "All matching chats are pinned above."
                    : "Your chats will appear here."}
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {recentChats.map((conv) => (
                    <ChatRow
                      key={conv._id}
                      conv={conv}
                      isActive={conv._id === activeConversationId}
                      projects={projects}
                      activeProjectId={activeProjectId}
                      menuOpen={openChatMenuId === conv._id}
                      onToggleMenu={(id) => {
                        setOpenProjectMenuId(null);
                        setProfileMenuOpen(false);
                        setOpenChatMenuId(openChatMenuId === id ? null : id);
                      }}
                      onCloseMenu={() => setOpenChatMenuId(null)}
                      onSelect={onSelectConversation}
                      onRename={onRenameConversation}
                      onPin={onPinConversation}
                      onShare={onShareConversation}
                      onCopy={onCopyConversation}
                      onAssignProject={onAssignProject}
                      onOpenNewProject={onNewProject}
                      onDelete={onDeleteConversation}
                    />
                  ))}
                </ul>
              ))}
          </section>
        </div>

        {/* Usage and account menu */}
        <div className="account-footer">
          {profileMenuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-full left-2.5 right-2.5 z-50 mb-2 rounded-2xl border border-slate-200 bg-white p-2 text-xs shadow-2xl dark:border-white/15 dark:bg-[#161D2F]"
            >
              <p className="px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Accounts ({accounts.length}/2)
              </p>

              <div className="space-y-0.5">
                {accounts.map((acc) => {
                  const isCurrent = acc.id === user?.id;
                  return (
                    <div
                      key={acc.id}
                      className={`flex items-center gap-1 rounded-xl px-1.5 py-1 transition ${
                        isCurrent
                          ? "bg-indigo-50/80 dark:bg-indigo-500/15"
                          : "hover:bg-slate-100 dark:hover:bg-white/10"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSwitchClick(acc.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-[10px] font-semibold text-white">
                          {getInitials(acc.name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-slate-800 dark:text-white">
                            {acc.name}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {acc.email}
                          </p>
                        </div>
                        {isCurrent && <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />}
                      </button>
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => onRemoveAccount(acc.id)}
                          className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/20 dark:hover:text-rose-300"
                          title="Remove saved account"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {switchError && (
                <p className="px-2 pt-1 text-[10px] text-rose-500">{switchError}</p>
              )}

              <button
                type="button"
                disabled={!canAddAccount}
                onClick={() => {
                  setProfileMenuOpen(false);
                  navigate("/auth?addAccount=1");
                }}
                className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <UserPlus className="h-3.5 w-3.5 text-slate-400" />
                <span>{canAddAccount ? "Add account" : "Max 2 accounts added"}</span>
              </button>

              <div className="my-1.5 border-t border-slate-100 dark:border-white/10" />

              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onOpenProfile();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <UserCog className="h-3.5 w-3.5 text-slate-400" />
                Profile
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
              >
                {isDark ? (
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-slate-400" />
                )}
                {isDark ? "Switch to light mode" : "Switch to dark mode"}
              </button>

              <div className="my-1.5 border-t border-slate-100 dark:border-white/10" />

              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onLogout();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
              >
                <LogOut className="h-3.5 w-3.5" />
                Log out {accounts.length > 1 ? "active account" : ""}
              </button>
            </div>
          )}

          {/* Quota bar */}
          <div className="mb-3 px-1.5">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Daily questions</span>
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {qUsed} / {qLimit}
              </span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  qPercent >= 90
                    ? "bg-rose-500"
                    : qPercent >= 70
                    ? "bg-amber-500"
                    : "bg-gradient-to-r from-indigo-500 to-violet-500"
                }`}
                style={{ width: `${qPercent}%` }}
              />
            </div>
          </div>

          {/* Clickable Profile Trigger */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenChatMenuId(null);
              setOpenProjectMenuId(null);
              setSwitchError("");
              setProfileMenuOpen((prev) => !prev);
            }}
            aria-expanded={profileMenuOpen}
            className="flex w-full items-center justify-between gap-2 rounded-xl p-1.5 text-left transition hover:bg-slate-200/60 dark:hover:bg-white/[0.07]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-700 to-slate-900 text-xs font-semibold text-white dark:from-indigo-500 dark:to-violet-600">
                {getInitials(user?.name)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-800 dark:text-white">
                  {user?.name}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {user?.profile?.organization || user?.email}
                </p>
              </div>
            </div>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" />
          </button>
        </div>
      </div>
    </aside>
  );
}
