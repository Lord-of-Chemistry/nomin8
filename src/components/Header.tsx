
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type HeaderProps = {
  rightContent?: ReactNode;
  className?: string;
};

function Header({ rightContent, className = "" }: HeaderProps) {
  return (
    <header
      className={`relative z-20 flex w-full min-h-16 items-center justify-between border-b border-border px-5 sm:px-8 lg:px-12 xl:px-16 ${className}`}
    >
      <Link
        to="/"
        aria-label="Nomin8 home"
        className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-text"
      >
        nomin8<span className="text-primary">.</span>
      </Link>

      <div className="flex items-center gap-3 sm:gap-5">
        {rightContent}
      </div>
    </header>
  );
}

export default Header;
