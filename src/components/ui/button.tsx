import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-pin text-white shadow-button hover:bg-pin-hover",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-sunken",
  ghost: "text-ink hover:bg-sunken",
  danger: "border border-[#f1c6c0] bg-surface text-[#a1281b] hover:bg-[#fdf0ee]",
};

const BASE =
  "relative overflow-hidden inline-flex h-10 items-center md:h-[40px] justify-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap " +
  "transition-[background,box-shadow,transform] duration-150 active:scale-[.96] disabled:cursor-not-allowed disabled:opacity-50";

export function Button({
  variant = "secondary",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button data-fx className={cn(BASE, VARIANTS[variant], className)} {...props} />;
}

export function ButtonLink({
  variant = "secondary",
  className,
  href,
  children,
}: {
  variant?: Variant;
  className?: string;
  href: ComponentProps<typeof Link>["href"];
  children: ReactNode;
}) {
  return (
    <Link data-fx href={href} className={cn(BASE, "no-underline", VARIANTS[variant], className)}>
      {children}
    </Link>
  );
}
