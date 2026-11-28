type GoogleAuthButtonProps = {
  onClick: () => void;
  separatorLabel: string;
  ariaLabel: string;
  disabled?: boolean;
};

export default function GoogleAuthButton({
  onClick,
  separatorLabel,
  ariaLabel,
  disabled = false,
}: GoogleAuthButtonProps) {
  return (
    <div className="mt-6">
      <div className="mb-3 flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.2em] text-slate-400">
        <span className="h-px flex-1 bg-slate-200" />
        <span>{separatorLabel}</span>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          className="flex appearance-none items-center justify-center rounded-xl border-0 bg-transparent p-2 text-slate-700 shadow-none transition duration-200 hover:scale-110 hover:bg-transparent hover:text-blue-700 focus:outline-none focus:ring-0 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={ariaLabel}
          title={ariaLabel}
        >
          <img src="/connexion/google_icon.svg" alt="Google" className="h-7 w-7" />
        </button>
      </div>
    </div>
  );
}
