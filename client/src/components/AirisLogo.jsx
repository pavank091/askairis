const SIZE_MAP = {
  sm: { box: "h-8 w-8 rounded-xl p-1", img: "h-full w-full" },
  md: { box: "h-10 w-10 rounded-xl p-1.5", img: "h-full w-full" },
  lg: { box: "h-14 w-14 rounded-2xl p-2", img: "h-full w-full" },
};

export function AirisLogo({ size = "sm", bare = false, className = "" }) {
  const s = SIZE_MAP[size] || SIZE_MAP.sm;

  if (bare) {
    return (
      <img
        src="/airis-logo.png"
        alt="Airis"
        className={`object-contain select-none ${s.box.split(" ").slice(0, 2).join(" ")} ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center bg-[#0F1525] shadow-sm ring-1 ring-slate-900/10 dark:bg-white/[0.06] dark:ring-white/10 ${s.box} ${className}`}
    >
      <img src="/airis-logo.png" alt="Airis" className={`object-contain select-none ${s.img}`} />
    </div>
  );
}
