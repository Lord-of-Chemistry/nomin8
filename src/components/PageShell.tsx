import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";

interface PageShellProps {
  eyebrow: string;
  title: string;
  accent: string;
  description: string;
  children: ReactNode;
  sideContent?: ReactNode;
}

function PageShell({
  eyebrow,
  title,
  accent,
  description,
  children,
  sideContent,
}: PageShellProps) {
  const reduceMotion = useReducedMotion();

  return (
    <main className="relative isolate flex min-h-screen items-center overflow-hidden bg-bg px-6 py-12 text-text sm:px-10 lg:px-20">

      {/* Background atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -left-40 top-0 h-[500px] w-[500px] rounded-full bg-primary/15 blur-[140px]" />

        <div className="absolute -right-32 bottom-0 h-[450px] w-[450px] rounded-full bg-primary/20 blur-[140px]" />

        {/* Decorative rings */}
        <motion.div
          animate={
            reduceMotion ? {} : { rotate: 360 }
          }
          transition={{
            duration: 35,
            repeat: Infinity,
            ease: "linear",
          }}
          className="absolute -right-32 top-1/2 h-[600px] w-[600px] -translate-y-1/2 rounded-full border border-dashed border-primary-light/10"
        />

        <div className="absolute right-[5%] top-[15%] text-7xl font-bold text-primary/10">
          ✳
        </div>

        <div className="absolute bottom-[10%] left-[8%] text-6xl font-bold text-accent/10">
          ?
        </div>
      </div>

      <div className="mx-auto w-full max-w-[1200px]">

        {/* Back navigation */}
        <Link
          to="/"
          className="mb-12 inline-flex items-center gap-2 text-sm text-text-muted transition-colors hover:text-accent"
        >
          <span>←</span>
          Back to home
        </Link>

        <div className="grid items-center gap-12 lg:grid-cols-[1fr_0.9fr] lg:gap-20">

          {/* LEFT — Content */}
          <motion.div
            initial={
              reduceMotion
                ? { opacity: 0 }
                : { opacity: 0, x: -25 }
            }
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
          >
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.2em] text-primary-light">
              {eyebrow}
            </p>

            <h1 className="max-w-162.5 font-heading text-5xl font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
              {title}
              <br />
              <span className="text-accent">
                {accent}
              </span>
            </h1>

            <p className="mt-5 max-w-md text-base leading-relaxed text-text-muted sm:text-lg">
              {description}
            </p>

            {/* Actual page content */}
            <div className="mt-9 max-w-md">
              {children}
            </div>
          </motion.div>

          {/* RIGHT — Decorative / preview content */}
          {sideContent && (
            <motion.div
              initial={
                reduceMotion
                  ? { opacity: 0 }
                  : {
                      opacity: 0,
                      y: 30,
                      rotate: 4,
                    }
              }
              animate={{
                opacity: 1,
                y: 0,
                rotate: 0,
              }}
              transition={{
                type: "spring",
                stiffness: 100,
                damping: 17,
                delay: reduceMotion ? 0 : 0.15,
              }}
              className="hidden lg:block"
            >
              {sideContent}
            </motion.div>
          )}
        </div>
      </div>
    </main>
  );
}

export default PageShell;