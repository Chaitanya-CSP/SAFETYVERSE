import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  ShieldAlert,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { ToastItem, ToastTone } from '../hooks/useAppContext';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  children: ReactNode;
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-[#F28C28] text-[#171C22] border border-[#D97719] hover:bg-[#D97719] hover:text-white font-semibold',
  secondary:
    'bg-white text-[#171C22] border border-[#D9DEE2] hover:bg-[#F5F4EF] font-medium',
  danger:
    'bg-[#C7473B] text-white border border-[#A8382E] hover:bg-[#A8382E] font-semibold',
  ghost:
    'bg-transparent text-[#252D35] border border-transparent hover:bg-[#E7E5DE] font-medium',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  const sizing = size === 'sm' ? 'min-h-8 px-3 py-1.5 text-xs' : 'min-h-10 px-4 py-2 text-sm';
  return (
    <button
      type={type}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-[4px] transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${sizing} ${BUTTON_VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const STATUS_STYLE: Record<StatusTone, { wrap: string; Icon: LucideIcon }> = {
  success: {
    wrap: 'bg-[#E6F3EE] text-[#1B6044] border-[#B4DACB]',
    Icon: CheckCircle2,
  },
  warning: {
    wrap: 'bg-[#FBF3E0] text-[#7D580E] border-[#E7C983]',
    Icon: Clock,
  },
  danger: {
    wrap: 'bg-[#FAECEB] text-[#962D24] border-[#E5B5B0]',
    Icon: ShieldAlert,
  },
  info: {
    wrap: 'bg-[#EBF0F4] text-[#3B5263] border-[#C2CFD9]',
    Icon: Info,
  },
  neutral: {
    wrap: 'bg-[#ECEBE6] text-[#3A434D] border-[#D9DEE2]',
    Icon: AlertTriangle,
  },
};

export function StatusBadge({
  tone,
  label,
  iconOverride: IconOverride,
}: {
  tone: StatusTone;
  label: string;
  iconOverride?: LucideIcon;
}) {
  const cfg = STATUS_STYLE[tone];
  const Icon = IconOverride ?? cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-xs font-semibold tracking-tight whitespace-nowrap ${cfg.wrap}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  className = '',
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-[6px] border border-[#D9DEE2] bg-white ${className}`}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D9DEE2] px-5 py-3.5">
          <div>
            {title && <h2 className="text-sm font-semibold text-[#171C22]">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-[#4C5661]">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function ProgressBar({
  value,
  label,
  tone = 'accent',
}: {
  value: number;
  label: string;
  tone?: 'accent' | 'success' | 'info';
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const barColor =
    tone === 'success' ? 'bg-[#237A57]' : tone === 'info' ? 'bg-[#526C80]' : 'bg-[#F28C28]';
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-medium text-[#252D35]">{label}</span>
        <span className="font-semibold text-[#171C22] tabular-nums">{clamped}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 w-full overflow-hidden rounded-[2px] bg-[#E5E7EB]"
      >
        <div className={`h-full ${barColor} transition-all`} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon = Info,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[4px] border border-dashed border-[#C7CED4] bg-[#FAF9F5] px-6 py-10 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-[4px] border border-[#D9DEE2] bg-white text-[#526C80]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-[#171C22]">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[#4C5661]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = 'Loading records...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-2.5 py-10 text-sm text-[#4C5661]"
    >
      <Loader2 className="h-4 w-4 animate-spin text-[#526C80]" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBanner({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-start justify-between gap-3 rounded-[4px] border border-[#E5B5B0] bg-[#FAECEB] px-4 py-3 text-sm text-[#7D231B]"
    >
      <div className="flex items-start gap-2.5">
        <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">{title}</p>
          <p className="mt-0.5 text-xs leading-relaxed">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry Connection
        </Button>
      )}
    </div>
  );
}

const TOAST_STYLES: Record<ToastTone, string> = {
  info: 'border-[#526C80] bg-[#171C22] text-white',
  success: 'border-[#237A57] bg-[#173B2D] text-white',
  warning: 'border-[#D9A441] bg-[#46320B] text-white',
  danger: 'border-[#C7473B] bg-[#4F1915] text-white',
};

export function ToastRegion({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="no-print fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.tone === 'danger' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-3 rounded-[4px] border-l-4 px-3.5 py-2.5 text-xs shadow-lg ${TOAST_STYLES[toast.tone]}`}
        >
          <span className="leading-relaxed">{toast.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
            className="cursor-pointer rounded p-0.5 text-white/80 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
