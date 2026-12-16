import type { ReactNode } from "react";

type HeaderProps = {
  rightContent?: ReactNode;
  className?: string;
};

function Header({ rightContent, className = "" }: HeaderProps) {
  return (
    <header
      className={`h-16 md:h-15 flex items-center justify-between border-b border-border mx-4 md:mx-6 ${className}`}
    >
      <h2 className="font-heading text-2xl md:text-3xl text-text p-5">
        nomin8<span className="text-primary">.</span>
      </h2>

      <div className="flex items-center gap-4">{rightContent}</div>
    </header>
  );
}

export default Header;
