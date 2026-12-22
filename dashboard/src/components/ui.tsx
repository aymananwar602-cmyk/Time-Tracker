import { AlertTriangle, Check, Eye, EyeOff, LoaderCircle, PencilLine, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import type { EntryStatus } from '../types';

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

const BUTTONS = {
  primary: 'bg-action text-action-ink hover:brightness-95 font-semibold',
  quiet: 'border border-line bg-well text-ink hover:border-done',
  selected: 'border border-done bg-good-fill text-good font-semibold',
  danger: 'border border-transparent bg-bad-fill text-bad hover:border-bad',
  bare: 'text-soft hover:bg-well hover:text-ink',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  look?: keyof typeof BUTTONS;
  icon?: LucideIcon;
  busy?: boolean;
  small?: boolean;
}

export function Button({ look = 'quiet', icon: Icon, busy, small, className, children, disabled, ...rest }: ButtonProps) {
  const Mark = busy ? LoaderCircle : Icon;
  return (
    <button
      type="button"
      disabled={disabled || busy}
      className={cx(
        'inline-flex touch-manipulation items-center justify-center gap-2 rounded-[0.625rem] whitespace-nowrap transition duration-150 select-none active:scale-[0.97] disabled:opacity-55 disabled:active:scale-100',
        // Small buttons grow to a 40 px target on touch screens.
        small ? 'h-8 px-2.5 text-[0.8125rem] pointer-coarse:h-10' : 'h-10 px-4 text-sm',
        !children && (small ? 'w-8 px-0 pointer-coarse:w-10' : 'w-10 px-0'),
        BUTTONS[look],
        className,
      )}
      {...rest}
    >
      {Mark && <Mark aria-hidden className={cx('size-4 shrink-0', busy && 'animate-spin')} strokeWidth={2.2} />}
      {children}
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[0.8125rem] font-medium text-soft">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-faint">{hint}</span>}
    </label>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange(value: T): void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex h-10 rounded-[0.625rem] border border-line bg-well p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cx(
            'rounded-md px-3 text-[0.8125rem] font-medium transition',
            value === option.value ? 'bg-raised text-ink shadow-sm' : 'text-soft hover:text-ink',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Panel({
  title,
  aside,
  children,
  className,
}: {
  title?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx('glass min-w-0 rounded-2xl', className)}>
      {title && (
        <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pt-4 pb-3">
          <h2 className="text-[1.0625rem] font-bold">{title}</h2>
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}

export function Avatar({ name, url, size = 34 }: { name: string; url: string | null; size?: number }) {
  const style = { width: size, height: size, fontSize: size * 0.36 };
  if (url) return <img src={url} alt="" style={style} className="shrink-0 rounded-full object-cover" />;
  const initials = name.split(' ').slice(0, 2).map((part) => part[0]).join('');
  return (
    <span aria-hidden style={style} className="grid shrink-0 place-items-center rounded-full bg-[#2f4a63] font-semibold text-[#cfeae0]">
      {initials}
    </span>
  );
}

const STATUS = {
  pending: { label: 'Pending', icon: null, look: 'bg-warn-fill text-warn' },
  approved: { label: 'Approved', icon: Check, look: 'bg-good-fill text-good' },
  corrected: { label: 'Corrected', icon: PencilLine, look: 'bg-well text-soft border border-line' },
} as const;

export function StatusBadge({ status, running }: { status: EntryStatus; running?: boolean }) {
  if (running) {
    return (
      <Badge look="bg-good-fill text-good">
        <span className="size-1.5 rounded-full bg-current" /> Working
      </Badge>
    );
  }
  const { label, icon: Icon, look } = STATUS[status];
  return (
    <Badge look={look}>
      {Icon ? <Icon aria-hidden className="size-3" strokeWidth={2.6} /> : <span className="size-1.5 rounded-full border-[1.5px] border-current" />}
      {label}
    </Badge>
  );
}

export function Badge({ look, children }: { look: string; children: ReactNode }) {
  return (
    <span className={cx('inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap', look)}>
      {children}
    </span>
  );
}

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cx('skeleton', className)} />;

/** A password field with a show and hide switch. */
export function PasswordInput({ className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <span className="relative block">
      <input {...props} type={visible ? 'text' : 'password'} className={cx('field pr-11', className)} />
      <button
        type="button"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-[0.625rem] text-faint transition hover:text-ink"
      >
        <Icon aria-hidden className="size-[1.125rem]" />
      </button>
    </span>
  );
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A number that counts up to its new value instead of jumping. */
export function useCountUp(target: number, durationMs = 900): number {
  const [shown, setShown] = useState(reducedMotion() ? target : 0);
  const from = useRef(shown);
  useEffect(() => {
    if (reducedMotion()) return setShown(target);
    const start = performance.now();
    const origin = from.current;
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min((now - start) / durationMs, 1);
      const eased = 1 - (1 - progress) ** 3;
      const value = origin + (target - origin) * eased;
      from.current = value;
      setShown(value);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);
  return shown;
}

export function CountUp({ value, format = (n) => String(Math.round(n)) }: { value: number; format?: (value: number) => string }) {
  const shown = useCountUp(value);
  return (
    <>
      <span aria-hidden>{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}

export function Message({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-well text-done">
        <Icon aria-hidden className="size-6" />
      </span>
      <p className="font-display text-base font-bold">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-soft">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export const LoadError = ({ error, retry }: { error: Error; retry(): void }) => (
  <Message icon={AlertTriangle} title="This could not be loaded" action={<Button onClick={retry}>Try again</Button>}>
    {error.message}
  </Message>
);

export function Dialog({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  // Plays the closing animation first. Escape and the close button both end here.
  const close = () => {
    const dialog = ref.current;
    if (!dialog || dialog.dataset.closing) return;
    if (reducedMotion()) return dialog.close();
    dialog.dataset.closing = 'true';
    setTimeout(() => dialog.close(), 160);
  };
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onMouseDown={(event) => event.target === ref.current && close()}
      className={cx(
        'overflow-y-auto border border-line bg-raised p-0 text-ink shadow-2xl',
        // A sheet from the bottom on phones, a centred card elsewhere.
        'max-sm:mx-0 max-sm:mt-auto max-sm:mb-0 max-sm:max-h-[92dvh] max-sm:w-full max-sm:max-w-none max-sm:rounded-t-3xl max-sm:border-b-0',
        'sm:m-auto sm:max-h-[calc(100dvh-2rem)] sm:w-[min(31rem,calc(100vw-2rem))] sm:rounded-3xl',
      )}
    >
      <div className="p-6 max-sm:pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <span aria-hidden className="mx-auto -mt-2 mb-4 block h-1 w-10 rounded-full bg-line sm:hidden" />
        <header className="mb-5 flex items-start justify-between gap-4">
          <h2 className="text-xl font-bold">{title}</h2>
          <Button look="bare" small icon={X} aria-label="Close" onClick={close} className="-mt-1 -mr-2" />
        </header>
        {children}
      </div>
    </dialog>
  );
}
