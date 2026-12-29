/** Сердечко занимает всю свою рамку; заливка и толщина контура — классами. */
export default function HeartIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="2 2.4 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 20.3 4.6 12.9a4.9 4.9 0 0 1 0-6.9 4.9 4.9 0 0 1 6.9 0l.5.5.5-.5a4.9 4.9 0 0 1 6.9 0 4.9 4.9 0 0 1 0 6.9Z" />
    </svg>
  );
}
