import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";

/** Le coin haut gauche se replie, comme le revers du logo ; il s'ouvre un peu plus au survol. */
const VARIANTS: Record<Variant, string> = {
  primary: "rv-btn rv-k rv-revers",
  secondary: "rv-btn rv-c2 rv-revers",
  ghost: "rv-btn rv-nu",
  danger: "rv-btn rv-danger rv-revers",
};

export function Button({ variant = "secondary", className, ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={cn(VARIANTS[variant], className)} {...props} />;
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
    <Link href={href} className={cn(VARIANTS[variant], "no-underline", className)}>
      {children}
    </Link>
  );
}
