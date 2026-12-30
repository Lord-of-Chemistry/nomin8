import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type HeaderProps = {
  rightContent?: ReactNode;
  className?: string;
};

function Header({ rightContent, className = "" }: HeaderProps) {
  return (
    <header
      className={`relative z-20 flex min-h-14 w-full shrink-0 items-center justify-between border-b border-border px-4 sm:min-h-16 sm:px-6 lg:px-10 ${className}`}
    >
      <Link
        to="/"
        aria-label="Nomin8 home"
        className="font-heading text-xl font-bold tracking-tight text-text transition-opacity hover:opacity-80 sm:text-2xl"
      >
        nomin8<span className="text-primary">.</span>
      </Link>

      {rightContent && (
        <div className="flex items-center gap-2 sm:gap-4">
          {rightContent}
        </div>
      )}
    </header>
  );
}

export default Header;