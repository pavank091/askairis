import { useCallback, useEffect, useRef, useState } from "react";
import { api, getApiError } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { Sidebar } from "../components/Sidebar.jsx";
import { ChatWindow } from "../components/ChatWindow.jsx";
import { ProfileModal } from "../components/ProfileModal.jsx";
import { ProjectModal } from "../components/ProjectModal.jsx";
import { ShareModal } from "../components/ShareModal.jsx";

const API_BASE = import.meta.env.VITE_API_URL || "/api";

function getInitialSidebarState() {
  try {
    const saved = localStorage.getItem("ragbot_sidebar");
    if (saved === "closed") return false;
  } catch {
    // ignore storage errors
  }
  return true;
}

function formatConversationForCopy(conv) {
  const lines = [`# ${conv.title || "Airis Chat"}`, ""];
  for (const m of conv.messages || []) {
    const label = m.role === "user" ? "User" : "Assistant";
    lines.push(`**${label}:**\n${m.content}`);
    if (!m.insufficientContext && m.citations?.length > 0) {
      const refs = m.citations.map((c) => `${c.documentName} p.${c.pageNumber}`).join(", ");
      lines.push(`_Sources: ${refs}_`);
    }
    lines.push("");
  }
  return lines.join("\n").trim();
}

export function DashboardPage() {
  const {
    user,
    usage,
    setUsage,
    accounts,
    canAddAccount,
    switchAccount,
    removeAccount,
    updateProfile,
    logout,
  } = useAuth();

  const [documents, setDocuments] = useState([]);
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadNotice, setUploadNotice] = useState("");

  const [projects, setProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState(null);
  const [projectModalState, setProjectModalState] = useState({ open: false, project: null });

  const [searchQuery, setSearchQuery] = useState("");
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [conversationTitle, setConversationTitle] = useState("");
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const [streamStatus, setStreamStatus] = useState("");
  const [chatError, setChatError] = useState("");
  const [chatNotice, setChatNotice] = useState("");

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [shareState, setShareState] = useState({
    open: false,
    conversation: null,
    shareUrl: "",
    loading: false,
  });

  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(getInitialSidebarState);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const abortControllerRef = useRef(null);

  const showNotice = useCallback((msg) => {
    setChatNotice(msg);
    setTimeout(() => {
      setChatNotice((cur) => (cur === msg ? "" : cur));
    }, 2400);
  }, []);

  const toggleDesktopSidebar = () => {
    setDesktopSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("ragbot_sidebar", next ? "open" : "closed");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const fetchDocuments = useCallback(async () => {
    try {
      const res = await api.get("/documents");
      const docs = res.data.documents || [];
      setDocuments(docs);
      if (res.data.usage) setUsage(res.data.usage);
      return docs;
    } catch (err) {
      console.error("Failed to fetch documents:", err);
      return [];
    }
  }, [setUsage]);

  const fetchProjects = useCallback(async () => {
    try {
      const res = await api.get("/projects");
      setProjects(res.data.projects || []);
    } catch (err) {
      console.error("Failed to fetch projects:", err);
    }
  }, []);

  const fetchConversations = useCallback(
    async (q = searchQuery, projId = activeProjectId) => {
      try {
        const params = {};
        if (q && q.trim()) params.q = q.trim();
        if (projId) params.projectId = projId;
        const res = await api.get("/chat/conversations", { params });
        setConversations(res.data.conversations || []);
      } catch (err) {
        console.error("Failed to fetch conversations:", err);
      }
    },
    [searchQuery, activeProjectId]
  );

  // Reset workspace completely whenever active user changes (e.g. account switching)
  useEffect(() => {
    abortControllerRef.current?.abort();
    setSending(false);
    setStreamStatus("");
    setActiveConversationId(null);
    setConversationTitle("");
    setMessages([]);
    setSelectedDocIds([]);
    setActiveProjectId(null);
    setSearchQuery("");
    setChatError("");
    setChatNotice("");
    setUploadError("");
    setUploadNotice("");
    fetchDocuments();
    fetchProjects();
    fetchConversations("", null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Debounced live search & project filter
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchConversations(searchQuery, activeProjectId);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, activeProjectId, fetchConversations]);

  // Poll every 2.5s only while any PDF is still pending or processing
  const hasInFlightDocs = documents.some(
    (d) => d.status === "pending" || d.status === "processing"
  );

  useEffect(() => {
    if (!hasInFlightDocs) return;
    const timer = setInterval(fetchDocuments, 2500);
    return () => clearInterval(timer);
  }, [hasInFlightDocs, fetchDocuments]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleToggleDoc = (docId) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleSelectAllReady = () => {
    setSelectedDocIds(documents.filter((d) => d.status === "ready").map((d) => d._id));
  };

  const handleClearSelectedDocs = () => {
    setSelectedDocIds([]);
  };

  const handleUploadFiles = async (files) => {
    setUploadError("");
    setUploadNotice("");

    if (files.length > 5) {
      setUploadError("You can upload up to 5 PDFs at a time.");
      return;
    }

    const oversized = files.find((f) => f.size > 10 * 1024 * 1024);
    if (oversized) {
      setUploadError(`"${oversized.name}" exceeds the 10 MB limit.`);
      return;
    }

    const formData = new FormData();
    files.forEach((f) => formData.append("files", f));

    setUploading(true);
    try {
      const res = await api.post("/documents/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const skippedCount = res.data.skipped?.length || 0;
      const notice = skippedCount
        ? `${res.data.documents.length} queued, ${skippedCount} skipped (${res.data.skipped[0].reason})`
        : `${res.data.documents.length} PDF(s) queued — processing in background.`;
      setUploadNotice(notice);
      if (res.data.usage) setUsage(res.data.usage);
      await fetchDocuments();
    } catch (err) {
      setUploadError(getApiError(err, "Upload failed."));
    } finally {
      setUploading(false);
    }
  };

  const detachDocument = (docId) => {
    setDocuments((prev) => prev.filter((d) => d._id !== docId));
    setSelectedDocIds((prev) => prev.filter((id) => id !== docId));
    setProjects((prev) => prev.map((project) => ({
      ...project,
      documentIds: (project.documentIds || []).filter((id) => id !== docId),
    })));
  };

  const handleRetryDoc = async (failedDocId, file) => {
    setUploadError("");
    setUploadNotice("");
    if (file.size > 10 * 1024 * 1024) {
      setUploadError(`"${file.name}" exceeds the 10 MB limit.`);
      return;
    }
    try {
      await api.delete(`/documents/${failedDocId}`);
      detachDocument(failedDocId);
      await handleUploadFiles([file]);
    } catch (err) {
      setUploadError(getApiError(err, "Retry failed."));
    }
  };

  const handleDeleteDoc = async (docId, name) => {
    if (!window.confirm(`Delete "${name}" and all its indexed chunks?`)) return;
    try {
      const res = await api.delete(`/documents/${docId}`);
      detachDocument(docId);
      if (res.data.usage) setUsage(res.data.usage);
    } catch (err) {
      setUploadError(getApiError(err, "Failed to delete document."));
    }
  };

  // --- Projects ---
  const handleSelectProject = (projId) => {
    setActiveProjectId(projId);
    if (projId) {
      const proj = projects.find((p) => String(p._id) === String(projId));
      if (proj?.documentIds?.length) {
        const readyIdSet = new Set(documents.filter((d) => d.status === "ready").map((d) => d._id));
        const restored = proj.documentIds.map(String).filter((id) => readyIdSet.has(id));
        setSelectedDocIds(restored);
      }
    }
  };

  const handleSaveProject = async ({ id, name, color, documentIds }) => {
    if (id) {
      const res = await api.patch(`/projects/${id}`, { name, color, documentIds });
      setProjects((prev) => prev.map((p) => (p._id === id ? res.data.project : p)));
      showNotice(`Updated project "${name}".`);
    } else {
      const res = await api.post("/projects", { name, color, documentIds });
      setProjects((prev) => [res.data.project, ...prev]);
      showNotice(`Created project "${name}".`);
    }
  };

  const handleDeleteProject = async (proj) => {
    if (!window.confirm(`Delete project "${proj.name}"? Chats inside will NOT be deleted.`)) return;
    try {
      await api.delete(`/projects/${proj._id}`);
      setProjects((prev) => prev.filter((p) => p._id !== proj._id));
      if (String(activeProjectId) === String(proj._id)) {
        setActiveProjectId(null);
      }
      fetchConversations(searchQuery, String(activeProjectId) === String(proj._id) ? null : activeProjectId);
      showNotice(`Deleted project "${proj.name}".`);
    } catch (err) {
      setChatError(getApiError(err, "Could not delete project."));
    }
  };

  // --- Conversations ---
  const handleSelectConversation = async (convId) => {
    setChatError("");
    abortControllerRef.current?.abort();
    setSending(false);
    setStreamStatus("");

    try {
      const res = await api.get(`/chat/conversations/${convId}`);
      const conv = res.data.conversation;
      setActiveConversationId(conv._id);
      setConversationTitle(conv.title);
      setMessages(conv.messages || []);

      const readyIdSet = new Set(documents.filter((d) => d.status === "ready").map((d) => d._id));
      const restoredIds = (conv.documentIds || [])
        .map((id) => String(id))
        .filter((id) => readyIdSet.has(id));
      setSelectedDocIds(restoredIds);

      setMobileSidebarOpen(false);
    } catch (err) {
      setChatError(getApiError(err, "Could not load conversation."));
    }
  };

  const handleNewChat = () => {
    abortControllerRef.current?.abort();
    setSending(false);
    setStreamStatus("");
    setActiveConversationId(null);
    setConversationTitle("");
    setMessages([]);
    setChatError("");
    setMobileSidebarOpen(false);
  };

  const handleRenameConversation = async (convId, newTitle) => {
    try {
      const res = await api.patch(`/chat/conversations/${convId}`, { title: newTitle });
      setConversations((prev) =>
        prev.map((c) => (c._id === convId ? { ...c, ...res.data.conversation } : c))
      );
      if (activeConversationId === convId) setConversationTitle(newTitle);
      showNotice("Chat renamed.");
    } catch (err) {
      setChatError(getApiError(err, "Could not rename chat."));
    }
  };

  const handlePinConversation = async (convId, isPinned) => {
    try {
      await api.patch(`/chat/conversations/${convId}`, { isPinned });
      await fetchConversations(searchQuery, activeProjectId);
      showNotice(isPinned ? "Chat pinned." : "Chat unpinned.");
    } catch (err) {
      setChatError(getApiError(err, "Could not update pin status."));
    }
  };

  const handleAssignProject = async (convId, projectId) => {
    try {
      await api.patch(`/chat/conversations/${convId}`, { projectId });
      await Promise.all([fetchProjects(), fetchConversations(searchQuery, activeProjectId)]);
      showNotice(projectId ? "Added to project." : "Removed from project.");
    } catch (err) {
      setChatError(getApiError(err, "Could not update project."));
    }
  };

  const handleCopyConversation = async (conv) => {
    try {
      const res = await api.get(`/chat/conversations/${conv._id}`);
      const formatted = formatConversationForCopy(res.data.conversation);
      await navigator.clipboard.writeText(formatted);
      showNotice("Full chat copied to clipboard.");
    } catch (err) {
      setChatError(getApiError(err, "Could not copy chat."));
    }
  };

  const handleShareConversation = async (conv) => {
    setShareState({ open: true, conversation: conv, shareUrl: "", loading: true });
    try {
      const res = await api.post(`/chat/conversations/${conv._id}/share`);
      const shareUrl = `${window.location.origin}/share/${res.data.shareId}`;
      setShareState({
        open: true,
        conversation: res.data.conversation || conv,
        shareUrl,
        loading: false,
      });
      setConversations((prev) =>
        prev.map((c) => (c._id === conv._id ? { ...c, ...res.data.conversation } : c))
      );
    } catch (err) {
      setShareState({ open: false, conversation: null, shareUrl: "", loading: false });
      setChatError(getApiError(err, "Could not create share link."));
    }
  };

  const handleRevokeShare = async () => {
    const conv = shareState.conversation;
    if (!conv?._id) return;
    try {
      const res = await api.delete(`/chat/conversations/${conv._id}/share`);
      setConversations((prev) =>
        prev.map((c) => (c._id === conv._id ? { ...c, ...res.data.conversation } : c))
      );
      setShareState({ open: false, conversation: null, shareUrl: "", loading: false });
      showNotice("Share link revoked.");
    } catch (err) {
      setChatError(getApiError(err, "Could not revoke share link."));
    }
  };

  const handleDeleteConversation = async (convId) => {
    try {
      await api.delete(`/chat/conversations/${convId}`);
      setConversations((prev) => prev.filter((c) => c._id !== convId));
      fetchProjects();
      if (convId === activeConversationId) {
        handleNewChat();
      }
    } catch (err) {
      setChatError(getApiError(err, "Could not delete conversation."));
    }
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setSending(false);
    setStreamStatus("");
    setMessages((prev) => prev.map((m) => (m.streaming ? { ...m, streaming: false } : m)));
  };

  const handleSendMessage = async (question) => {
    setChatError("");
    setStreamStatus("Reading your PDFs...");

    const tempUserId = `temp-user-${Date.now()}`;
    const tempBotId = `temp-bot-${Date.now()}`;

    setMessages((prev) => [
      ...prev,
      { _id: tempUserId, role: "user", content: question },
      { _id: tempBotId, role: "assistant", content: "", citations: [], streaming: true },
    ]);
    setSending(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const token = localStorage.getItem("ragbot_token");
      const response = await fetch(`${API_BASE}/chat/ask/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          question,
          conversationId: activeConversationId,
          documentIds: selectedDocIds,
          projectId: activeConversationId ? null : activeProjectId,
        }),
        signal: controller.signal,
      });

      if (response.status === 401) {
        localStorage.removeItem("ragbot_token");
        window.dispatchEvent(new Event("ragbot:unauthorized"));
        return;
      }

      if (!response.ok) {
        const errPayload = await response.json().catch(() => ({}));
        throw new Error(errPayload.error || `Request failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finishedWithDone = false;

      const handleEventBlock = (block) => {
        const lines = block.split("\n");
        let eventName = "message";
        let dataRaw = "";
        for (const line of lines) {
          if (line.startsWith("event:")) eventName = line.slice(6).trim();
          if (line.startsWith("data:")) dataRaw += line.slice(5).trim();
        }
        if (!dataRaw) return;
        const payload = JSON.parse(dataRaw);

        if (eventName === "status") {
          setStreamStatus(payload.message || "");
        } else if (eventName === "token") {
          setMessages((prev) =>
            prev.map((m) =>
              m._id === tempBotId ? { ...m, content: `${m.content}${payload.text || ""}` } : m
            )
          );
        } else if (eventName === "done") {
          finishedWithDone = true;
          setActiveConversationId(payload.conversationId);
          setConversationTitle(payload.title);
          setMessages(payload.messages || []);
          if (payload.usage) setUsage(payload.usage);
          fetchConversations(searchQuery, activeProjectId);
          fetchProjects();
        } else if (eventName === "error") {
          throw new Error(payload.error || "Streaming error.");
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";
        for (const block of parts) {
          if (block.trim()) handleEventBlock(block);
        }
      }

      if (buffer.trim()) {
        handleEventBlock(buffer);
      }

      if (!finishedWithDone) {
        setMessages((prev) =>
          prev
            .filter((m) => !(m._id === tempBotId && !m.content))
            .map((m) => (m._id === tempBotId ? { ...m, streaming: false } : m))
        );
        setChatError("Connection closed before the answer finished. Please send your question again.");
      }
    } catch (err) {
      if (err.name === "AbortError") {
        setMessages((prev) =>
          prev
            .filter((m) => !(m._id === tempBotId && !m.content))
            .map((m) => (m._id === tempBotId ? { ...m, streaming: false } : m))
        );
      } else {
        setMessages((prev) => prev.filter((m) => m._id !== tempUserId && m._id !== tempBotId));
        setChatError(err.message || "Failed to get answer.");
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setSending(false);
      setStreamStatus("");
    }
  };

  const readyDocs = documents.filter((d) => d.status === "ready");
  const openUpload = () => fileInputRef.current?.click();
  const clearUploadFeedback = () => {
    setUploadError("");
    setUploadNotice("");
  };

  // Allow dropping files anywhere in the workspace, including over the chat.
  const handleDrop = (event) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    setDragging(false);
    if (uploading) return;
    const files = Array.from(event.dataTransfer.files).filter(
      (file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
    );
    if (files.length) handleUploadFiles(files);
    else setUploadError("Choose a PDF file to upload.");
  };
  const activeProject = activeProjectId
    ? projects.find((p) => String(p._id) === String(activeProjectId)) || null
    : null;

  return (
    <div
      className="workspace flex h-dvh overflow-hidden"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          if (!uploading) setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
      }}
      onDrop={handleDrop}
    >
      <input ref={fileInputRef} type="file" hidden multiple accept="application/pdf,.pdf"
        onChange={(e) => {
          const files = Array.from(e.target.files);
          if (files.length) handleUploadFiles(files);
          e.target.value = "";
        }}
      />
      {dragging && (
        <div className="drop-overlay">Drop PDFs to upload</div>
      )}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      <Sidebar
        user={user}
        usage={usage}
        accounts={accounts}
        canAddAccount={canAddAccount}
        onSwitchAccount={switchAccount}
        onRemoveAccount={removeAccount}
        onOpenProfile={() => setProfileModalOpen(true)}
        documents={documents}
        selectedDocIds={selectedDocIds}
        onToggleDoc={handleToggleDoc}
        onSelectAllReady={handleSelectAllReady}
        onClearSelectedDocs={handleClearSelectedDocs}
        onUpload={openUpload}
        onRetryDoc={handleRetryDoc}
        uploading={uploading}
        onDeleteDoc={handleDeleteDoc}
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectProject={handleSelectProject}
        onNewProject={() => setProjectModalState({ open: true, project: null })}
        onEditProject={(proj) => setProjectModalState({ open: true, project: proj })}
        onDeleteProject={handleDeleteProject}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onRenameConversation={handleRenameConversation}
        onPinConversation={handlePinConversation}
        onShareConversation={handleShareConversation}
        onCopyConversation={handleCopyConversation}
        onAssignProject={handleAssignProject}
        onDeleteConversation={handleDeleteConversation}
        onLogout={logout}
        desktopOpen={desktopSidebarOpen}
        onToggleDesktop={toggleDesktopSidebar}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <ChatWindow
        messages={messages}
        sending={sending}
        streamStatus={streamStatus}
        error={chatError}
        notice={chatNotice}
        usage={usage}
        readyDocs={readyDocs}
        selectedDocIds={selectedDocIds}
        onToggleDoc={handleToggleDoc}
        onClearSelectedDocs={handleClearSelectedDocs}
        onUpload={openUpload}
        uploading={uploading}
        processing={hasInFlightDocs}
        uploadError={uploadError}
        uploadNotice={uploadNotice}
        onClearUploadFeedback={clearUploadFeedback}
        conversationTitle={conversationTitle}
        activeProject={activeProject}
        sidebarOpen={desktopSidebarOpen}
        onToggleSidebar={toggleDesktopSidebar}
        onSendMessage={handleSendMessage}
        onStopStreaming={handleStopStreaming}
        onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
      />

      {mobileSidebarOpen && (uploadError || uploadNotice) && (
        <button className="fixed inset-x-3 bottom-4 z-50 rounded-xl bg-slate-800 p-3 text-sm text-white shadow-lg lg:hidden"
          onClick={clearUploadFeedback}>
          {uploadError || uploadNotice} · Dismiss
        </button>
      )}

      <ProfileModal
        open={profileModalOpen}
        user={user}
        onClose={() => setProfileModalOpen(false)}
        onSave={updateProfile}
      />

      <ProjectModal
        open={projectModalState.open}
        initialProject={projectModalState.project}
        documents={documents}
        onClose={() => setProjectModalState({ open: false, project: null })}
        onSave={handleSaveProject}
      />

      <ShareModal
        open={shareState.open}
        conversation={shareState.conversation}
        shareUrl={shareState.shareUrl}
        loading={shareState.loading}
        onClose={() => setShareState({ open: false, conversation: null, shareUrl: "", loading: false })}
        onRevoke={handleRevokeShare}
      />
    </div>
  );
}
