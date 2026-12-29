import { Link } from "react-router-dom";
import {
  motion,
  useReducedMotion,
} from "motion/react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import HomeGamePreview from "../components/HomeGamePreview";

const friends = [
  { initial: "I", color: "#a78bfa" },
  { initial: "T", color: "#d7ff65" },
  { initial: "A", color: "#ff79c6" },
  { initial: "D", color: "#75a7ff" },
];

function HomePage() {
  const reduceMotion = useReducedMotion();

  const entrance = {
    hidden: {
      opacity: 0,
      y: reduceMotion ? 0 : 24,
    },
    visible: {
      opacity: 1,
      y: 0,
    },
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg text-text">

      {/* Background atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -left-32 top-20 h-96 w-96 rounded-full bg-primary/10 blur-[120px]" />

        <div className="absolute -right-32 top-40 h-[450px] w-[450px] rounded-full bg-primary/15 blur-[140px]" />

        <div className="absolute left-1/3 top-[65%] h-64 w-64 rounded-full bg-pop-pink/5 blur-[100px]" />
      </div>

      <div className="relative z-10">
        <Header />
      </div>

      <main className="relative z-10 flex flex-1 flex-col">

        {/* HERO */}
        <section className="mx-auto grid w-full max-w-[1440px] flex-1 items-center gap-4 px-6 py-12 sm:px-10 lg:min-h-[calc(100vh-150px)] lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:px-20 lg:py-20 xl:px-24">

          {/* LEFT SIDE */}
          <motion.div
            variants={{
              hidden: {},
              visible: {
                transition: {
                  staggerChildren: reduceMotion ? 0 : 0.12,
                },
              },
            }}
            initial="hidden"
            animate="visible"
            className="relative"
          >
            {/* Eyebrow */}
            <motion.div
              variants={entrance}
              className="mb-7 inline-flex items-center gap-2 rounded-full border border-primary-light/25 bg-primary/10 px-4 py-2"
            >
              <motion.span
                animate={
                  reduceMotion
                    ? {}
                    : {
                        scale: [1, 1.3, 1],
                        opacity: [1, 0.5, 1],
                      }
                }
                transition={{
                  duration: 2,
                  repeat: Infinity,
                }}
                className="h-2 w-2 rounded-full bg-accent"
              />

              <span className="text-[10px] font-bold tracking-[0.15em] text-primary-light sm:text-xs">
                FRIENDSHIPS WERE NEVER THIS SAFE.
              </span>
            </motion.div>

            {/* Headline */}
            <motion.h1
              variants={entrance}
              className="max-w-[760px] font-heading text-[3.25rem] font-bold leading-[0.98] tracking-[-0.055em] sm:text-7xl xl:text-[6.2rem]"
            >
              Good friends.
              <br />

              Bad ideas.
              <br />

              <span className="relative inline-block text-accent">
                Great games.
                <motion.svg
                  aria-hidden="true"
                  viewBox="0 0 440 22"
                  fill="none"
                  preserveAspectRatio="none"
                  className="absolute -bottom-2 left-0 h-3 w-full overflow-visible sm:-bottom-3 sm:h-4"
                >
                  <motion.path
                    d="M3 15C110 2 280 0 437 12"
                    stroke="currentColor"
                    strokeWidth="6"
                    strokeLinecap="round"
                    initial={{ pathLength: reduceMotion ? 1 : 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{
                      duration: reduceMotion ? 0 : 0.8,
                      delay: 0.6,
                    }}
                  />
                </motion.svg>
              </span>
            </motion.h1>

            {/* Description */}
            <motion.p
              variants={entrance}
              className="mt-8 max-w-[480px] text-base leading-relaxed text-text-muted sm:text-lg"
            >
              Turn your group chat into a game night.
              Vote, bluff, expose your friends, and discover
              who you can actually trust.
            </motion.p>

            {/* CTA */}
            <motion.div
              variants={entrance}
              className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <Link
                to="/create-room"
                className="group flex items-center justify-center gap-3 rounded-xl bg-accent px-7 py-4 font-heading text-base font-bold text-bg shadow-[0_8px_35px_rgba(215,255,101,0.15)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_45px_rgba(215,255,101,0.3)] active:scale-95"
              >
                Start the chaos

                <span className="transition-transform duration-300 group-hover:translate-x-1">
                  ↗
                </span>
              </Link>

              <Link
                to="/join"
                className="flex items-center justify-center gap-2 rounded-xl border border-border bg-surface/40 px-7 py-4 font-heading text-base font-bold text-text transition-all duration-300 hover:-translate-y-1 hover:border-primary-light hover:bg-surface-hover active:scale-95"
              >
                Join a room
                <span className="text-primary-light">→</span>
              </Link>
            </motion.div>

            {/* Social / friend stack */}
            <motion.div
              variants={entrance}
              className="mt-10 flex items-center gap-4"
            >
              <div className="flex -space-x-3">
                {friends.map((friend, index) => (
                  <motion.div
                    key={friend.initial}
                    initial={
                      reduceMotion
                        ? {}
                        : {
                            opacity: 0,
                            scale: 0.5,
                            x: -15,
                          }
                    }
                    animate={{
                      opacity: 1,
                      scale: 1,
                      x: 0,
                    }}
                    transition={{
                      delay: reduceMotion
                        ? 0
                        : 0.8 + index * 0.1,
                      type: "spring",
                    }}
                    style={{
                      backgroundColor: friend.color,
                      zIndex: friends.length - index,
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-full border-[3px] border-bg font-heading text-sm font-bold text-bg"
                  >
                    {friend.initial}
                  </motion.div>
                ))}
              </div>

              <div className="text-xs leading-relaxed text-text-muted">
                <span className="font-semibold text-text">
                  Real friends. Real opinions.
                </span>

                <br />

                <span>No bots. No boring evenings.</span>
              </div>
            </motion.div>
          </motion.div>

          {/* RIGHT SIDE — INTERACTIVE GAME */}
          <div className="relative w-full">
            <HomeGamePreview />
          </div>
        </section>

        {/* GAME IDENTITY STRIP */}
        <section className="relative overflow-hidden border-y border-border/60 bg-surface-deep/60">
          <motion.div
            initial={
              reduceMotion
                ? {}
                : { opacity: 0, y: 15 }
            }
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="mx-auto grid max-w-[1440px] grid-cols-1 divide-y divide-border/60 sm:grid-cols-3 sm:divide-x sm:divide-y-0"
          >
            <div className="flex items-center gap-4 px-8 py-6 sm:px-10 lg:px-16">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-2xl">
                🗳️
              </span>

              <div>
                <h3 className="font-heading font-bold text-text">
                  Vote.
                </h3>

                <p className="text-xs text-text-muted">
                  Somebody has to take the blame.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 px-8 py-6 sm:px-10 lg:px-16">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-pop-pink/10 text-2xl">
                🎭
              </span>

              <div>
                <h3 className="font-heading font-bold text-text">
                  Bluff.
                </h3>

                <p className="text-xs text-text-muted">
                  Trust absolutely nobody.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 px-8 py-6 sm:px-10 lg:px-16">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-2xl">
                👀
              </span>

              <div>
                <h3 className="font-heading font-bold text-text">
                  Expose.
                </h3>

                <p className="text-xs text-text-muted">
                  The truth is always messy.
                </p>
              </div>
            </div>
          </motion.div>
        </section>

        {/* FINAL MICROCOPY */}
        <div className="flex justify-center px-6 py-12 text-center">
          <p className="font-heading text-sm font-medium text-text-subtle">
            Made for friends.
            <span className="mx-2 text-primary-light">✳</span>
            Not responsible for the aftermath.
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default HomePage;