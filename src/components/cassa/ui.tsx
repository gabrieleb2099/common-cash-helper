import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="mx-4 mb-3 rounded-2xl border border-border bg-card px-4 py-3.5">
      {title && (
        <h2 className="mb-2.5 text-xs font-medium uppercase tracking-[0.12em] text-heading">
          {title}
        </h2>
      )}
      {children}
    </div>
  );
}

export function ListRow({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2.5 border-b border-dashed border-border-dashed py-2.5 text-sm last:border-b-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Who({ name, sub }: { name: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
      <div>{name}</div>
      {sub && <small className="block text-xs text-muted-foreground">{sub}</small>}
    </div>
  );
}

export function Chip({
  variant = "green",
  children,
  className,
  ...rest
}: {
  variant?: "green" | "bank" | "pay";
  children: ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const styles = {
    green: "bg-chip text-chip-foreground",
    bank: "bg-chip-bank text-chip-bank-foreground",
    pay: "bg-chip-pay text-chip-pay-foreground",
  }[variant];
  const cls = cn(
    "whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold",
    styles,
    className,
  );
  if (rest.onClick) {
    return (
      <button type="button" className={cls} {...rest}>
        {children}
      </button>
    );
  }
  return <span className={cls}>{children}</span>;
}

export function Amount({ value, strong }: { value: string; strong?: boolean }) {
  return (
    <span className={cn("font-mono tabular", strong && "font-bold")}>{value}</span>
  );
}

export function DeleteButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Elimina"
      onClick={onClick}
      className="px-1.5 py-1 text-[17px] text-destructive"
    >
      ✕
    </button>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="px-1.5 py-3 text-center text-[13.5px] text-muted-foreground">{children}</div>
  );
}

export function Field(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "mb-2 w-full appearance-none rounded-[10px] border border-input bg-card px-3 py-2.5 text-base text-foreground focus:border-ring focus:outline-2 focus:outline-ring",
        props.className,
      )}
    />
  );
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "mb-2 w-full appearance-none rounded-[10px] border border-input bg-card px-3 py-2.5 text-base text-foreground focus:border-ring focus:outline-2 focus:outline-ring",
        props.className,
      )}
    />
  );
}

export function ActionButton({
  variant = "primary",
  className,
  ...rest
}: { variant?: "primary" | "ghost" | "danger" } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const styles = {
    primary: "bg-primary text-primary-foreground active:bg-primary-dark",
    ghost: "bg-secondary text-secondary-foreground",
    danger: "bg-destructive text-destructive-foreground",
  }[variant];
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "w-full rounded-[10px] px-3 py-3 text-[15px] font-semibold",
        styles,
        className,
      )}
    />
  );
}

export function Segmented({
  options,
  value,
  onChange,
}: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="mb-2 flex gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "flex-1 rounded-[10px] border px-2 py-2.5 text-[13px]",
            value === o.value
              ? "border-primary bg-primary font-semibold text-primary-foreground"
              : "border-input bg-card text-secondary-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
