import Link from "next/link";
import { Loader2 } from "lucide-react";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "outline" | "outline-white" | "dark";
type Size = "md" | "lg";

const variantClasses: Record<Variant, string> = {
  // `border border-transparent` matches `outline`'s 1px border-box footprint
  // (invisible here) so the two variants come out pixel-equal in width when
  // sharing a `flex-1` row — without it, a flex item with `border: 0` ends up
  // narrower than a bordered sibling, since the border is added on top of an
  // otherwise-equal flex-basis-0 distribution.
  primary:
    "border border-transparent bg-primary-600 text-on-primary hover:bg-primary-700 shadow-sm hover:shadow-md focus-visible:ring-primary-600",
  secondary:
    "bg-white text-ink-800 border border-gray-200 hover:bg-gray-50 shadow-2xs hover:shadow-sm focus-visible:ring-primary-600",
  outline:
    "bg-transparent text-primary-600 border border-primary-600 hover:bg-primary-50 focus-visible:ring-primary-600",
  "outline-white":
    "bg-transparent text-white border border-white/70 hover:bg-white/10 focus-visible:ring-white",
  dark: "bg-ink-900 text-white hover:bg-black shadow-sm focus-visible:ring-ink-900",
};

const sizeClasses: Record<Size, string> = {
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-base",
};

const baseClasses =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold cursor-pointer transition-all duration-200 ease-out hover:scale-[1.02] hover:-translate-y-0.5 active:scale-[0.96] active:translate-y-0 active:brightness-95 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none";

interface CommonProps {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

type ButtonAsButton = CommonProps &
  ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined };

type ButtonAsLink = CommonProps &
  AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

type ButtonProps = ButtonAsButton | ButtonAsLink;

export default function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  className = "",
  children,
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;
  
  // Combine custom state classes with base/variant/size classes
  const classes = `${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${
    isDisabled ? "pointer-events-none opacity-50 cursor-not-allowed" : ""
  } ${loading ? "cursor-wait" : ""} ${className}`;

  if ("href" in props && props.href) {
    const { href, ...anchorProps } = props as AnchorHTMLAttributes<HTMLAnchorElement> & {
      href: string;
    };
    
    return (
      <Link 
        href={isDisabled ? "#" : href} 
        className={classes} 
        aria-disabled={isDisabled}
        tabIndex={isDisabled ? -1 : undefined}
        {...anchorProps}
      >
        {loading && <Loader2 className="size-4 animate-spin shrink-0" aria-hidden="true" />}
        {children}
      </Link>
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { disabled: _disabled, ...buttonProps } = props as ButtonHTMLAttributes<HTMLButtonElement>;

  return (
    <button
      className={classes}
      disabled={isDisabled}
      aria-busy={loading}
      {...buttonProps}
    >
      {loading && <Loader2 className="size-4 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}

