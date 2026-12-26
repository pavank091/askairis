// Build a separate, immutable transcript. The same PDF gets the same neutral
// label across all turns, even when multiple files have the same name.
export function createSnapshot({ title, messages }) {
  const labels = new Map();
  return {
    title,
    messages: messages.map(({ role, content, createdAt, insufficientContext, citations }) => ({
      role,
      content,
      createdAt,
      insufficientContext: Boolean(insufficientContext),
      citations: (citations || []).map(({ documentId, pageNumber }) => {
        const id = String(documentId);
        if (!labels.has(id)) labels.set(id, "PDF " + (labels.size + 1));
        return { documentName: labels.get(id), pageNumber };
      }),
    })),
  };
}
