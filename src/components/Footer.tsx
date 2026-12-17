
function Footer() {
  return (
    <footer className="w-full border-t border-border px-5 sm:px-8 lg:px-12 xl:px-16 py-6">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="font-heading text-sm font-bold text-text">
          nomin8<span className="text-primary">.</span>
        </p>

        <p className="font-body text-xs text-text-muted">
          Made for friends. Powered by WittySage.
        </p>

        <p className="text-[10px] tracking-widest text-text-subtle">
          A LITTLE CHAOS. A LOT OF OPINIONS.
        </p>
      </div>
    </footer>
  );
}

export default Footer;
