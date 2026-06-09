import { cn } from "./cn";

/** Centered page container with consistent horizontal padding + max width. */
export function Container({
  className,
  size = "md",
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { size?: "md" | "lg" }) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-6",
        size === "lg" ? "max-w-5xl" : "max-w-3xl",
        className,
      )}
      {...props}
    />
  );
}

/** Standard page heading block: title + optional description + right-side actions. */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        <h1 className="text-3xl font-bold leading-[1.1] tracking-[-0.022em]">{title}</h1>
        {description && (
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
