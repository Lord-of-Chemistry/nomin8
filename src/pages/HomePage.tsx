import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";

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
      y: reduceMotion ? 0 : 18,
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
        <div className="absolute -left-32 top-20 h-80 w-80 rounded-full bg-primary/10 blur-[110px]" />
        <div className="absolute -right-32 top-40 h-96 w-96 rounded-full bg-primary/15 blur-[130px]" />
        <div className="absolute left-1/3 top-[65%] h-64 w-64 rounded-full bg-pop-pink/5 blur-[100px]" />
      </div>

      <div className="relative z-10">
        <Header />
      </div>

      <main className="relative z-10 flex flex-1 flex-col">
        <section className="mx-auto grid w-full max-w-[1440px] flex-1 items-center gap-12 px-5 py-12 sm:px-8 sm:py-14 lg:min-h-[calc(100vh-130px)] lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:px-14 lg:py-12 xl:px-20">
          {/* LEFT SIDE */}
          <motion.div
            variants={{
              hidden: {},
              visible: {
                transition: {
                  staggerChildren: reduceMotion ? 0 : 0.1,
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
              className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary-light/25 bg-primary/10 px-3.5 py-2"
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
                transition={{ duration: 2, repeat: Infinity }}
                className="h-1.5 w-1.5 rounded-full bg-accent"
              />

              <span className="text-[9px] font-bold tracking-[0.14em] text-primary-light sm:text-[10px]">
                FRIENDSHIPS WERE NEVER THIS SAFE.
              </span>
            </motion.div>

            {/* Headline */}
            <motion.h1
              variants={entrance}
              className="max-w-[650px] font-heading text-[2.6rem] font-bold leading-[1.06] tracking-[-0.055em] sm:text-5xl xl:text-[3.8rem]"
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
                  className="absolute -bottom-2 left-0 h-3 w-full overflow-visible"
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
                      delay: 0.5,
                    }}
                  />
                </motion.svg>
              </span>
            </motion.h1>

            {/* Description */}
            <motion.p
              variants={entrance}
              className="mt-7 max-w-[440px] text-sm leading-7 text-text-muted sm:text-base"
            >
              Turn your group chat into a game night.
              Vote, bluff, expose your friends, and discover
              who you can actually trust.
            </motion.p>

            {/* CTA */}
            <motion.div
              variants={entrance}
              className="mt-7 flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-center"
            >
              <Link
                to="/create-room"
                className="group flex items-center justify-center gap-3 rounded-xl bg-accent px-6 py-3.5 font-heading text-sm font-bold text-bg shadow-[0_8px_30px_rgba(215,255,101,0.12)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_35px_rgba(215,255,101,0.25)] active:scale-[0.97]"
              >
                Start the chaos
                <span className="transition-transform duration-300 group-hover:translate-x-1">
                  ↗
                </span>
              </Link>

              <Link
                to="/join"
                className="flex items-center justify-center gap-2 rounded-xl border border-border bg-surface/40 px-6 py-3.5 font-heading text-sm font-bold text-text transition-all duration-300 hover:-translate-y-1 hover:border-primary-light hover:bg-surface-hover active:scale-[0.97]"
              >
                Join a room
                <span className="text-primary-light">→</span>
              </Link>
            </motion.div>

            {/* Friend stack */}
            <motion.div
              variants={entrance}
              className="mt-9 flex items-center gap-3.5"
            >
              <div className="flex -space-x-3">
                {friends.map((friend, index) => (
                  <motion.div
                    key={friend.initial}
                    initial={
                      reduceMotion
                        ? {}
                        : { opacity: 0, scale: 0.5, x: -12 }
                    }
                    animate={{ opacity: 1, scale: 1, x: 0 }}
                    transition={{
                      delay: reduceMotion ? 0 : 0.7 + index * 0.1,
                      type: "spring",
                    }}
                    style={{
                      backgroundColor: friend.color,
                      zIndex: friends.length - index,
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-bg font-heading text-xs font-bold text-bg"
                  >
                    {friend.initial}
                  </motion.div>
                ))}
              </div>

              <div className="text-[11px] leading-relaxed text-text-muted">
                <span className="font-semibold text-text">
                  Real friends. Real opinions.
                </span>
                <br />
                <span>No bots. No boring evenings.</span>
              </div>
            </motion.div>
          </motion.div>

          {/* RIGHT SIDE */}
          
        </section>
      </main>

      <Footer />
    </div>
  );
}

export default HomePage;