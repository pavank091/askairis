import { useEffect, useRef } from "react";

// Mount only while open. Native dialogs handle focus containment and restoration.
export function Dialog({ label, className = "app-modal", onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);

  return (
    <dialog className={className} ref={ref} aria-label={label} onCancel={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {children}
    </dialog>
  );
}
