import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

const players = [
  {
    name: "Ifeoma",
    initial: "I",
    color: "#a78bfa",
  },
  {
    name: "Tunde",
    initial: "T",
    color: "#d7ff65",
  },
  {
    name: "Akin",
    initial: "A",
    color: "#ff79c6",
  },
  {
    name: "Demi",
    initial: "D",
    color: "#75a7ff",
  },
];

const questions = [
  {
    question: "Who is most likely to become famous?",
    votes: [1, 1, 2, 0],
  },
  {
    question: "Who would survive a zombie apocalypse?",
    votes: [0, 1, 1, 2],
  },
  {
    question: "Who is most likely to start unnecessary drama?",
    votes: [1, 2, 0, 1],
  },
];

function HomeGamePreview() {
  const [round, setRound] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [finished, setFinished] = useState(false);

  const reduceMotion = useReducedMotion();

  const currentQuestion = questions[round];

  const totalVotes = currentQuestion.votes.reduce(
    (total, votes) => total + votes,
    0,
  );

  function castVote(index: number) {
    if (selected !== null || showResults) return;

    setSelected(index);

    window.setTimeout(
      () => {
        setShowResults(true);
      },
      reduceMotion ? 0 : 550,
    );
  }

  function nextRound() {
    if (round === questions.length - 1) {
      setFinished(true);
      return;
    }

    setRound((previous) => previous + 1);
    setSelected(null);
    setShowResults(false);
  }

  function restart() {
    setRound(0);
    setSelected(null);
    setShowResults(false);
    setFinished(false);
  }

  return (
    <div className="relative isolate mx-auto w-full max-w-[540px] py-12 sm:px-8">
      {/* Ambient purple glow */}
      <motion.div
        aria-hidden="true"
        animate={
          reduceMotion
            ? {}
            : {
                scale: [1, 1.15, 1],
                opacity: [0.4, 0.65, 0.4],
              }
        }
        transition={{
          duration: 6,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[75%] w-[85%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/30 blur-[100px]"
      />

      {/* Decorative orbit */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[12%] -z-10 rounded-full border border-dashed border-primary-light/20"
      />

      {/* Floating question mark */}
      <motion.div
        aria-hidden="true"
        animate={
          reduceMotion
            ? {}
            : {
                y: [0, -15, 0],
                rotate: [-12, -5, -12],
              }
        }
        transition={{
          duration: 4,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute -left-2 top-5 z-20 hidden select-none font-heading text-7xl font-bold text-primary-light/70 sm:block"
      >
        ?
      </motion.div>

      {/* Floating sparkle */}
      <motion.svg
        aria-hidden="true"
        width="54"
        height="54"
        viewBox="0 0 60 60"
        fill="none"
        animate={
          reduceMotion
            ? {}
            : {
                rotate: [0, 15, 0],
                scale: [1, 1.12, 1],
              }
        }
        transition={{
          duration: 3.5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute -right-1 top-8 z-20 hidden sm:block"
      >
        <path
          d="M30 0C32 19 41 28 60 30C41 32 32 41 30 60C28 41 19 32 0 30C19 28 28 19 30 0Z"
          fill="#d7ff65"
        />
      </motion.svg>

      {/* Main game card */}
      <motion.div
        initial={
          reduceMotion
            ? { opacity: 0 }
            : { opacity: 0, y: 40, rotate: -8, scale: 0.92 }
        }
        animate={{
          opacity: 1,
          y: 0,
          rotate: reduceMotion ? 0 : -3,
          scale: 1,
        }}
        whileHover={reduceMotion ? {} : { rotate: 0 }}
        transition={{
          type: "spring",
          stiffness: 110,
          damping: 15,
        }}
        className="relative overflow-hidden rounded-[28px] border border-primary-light/30 bg-surface-deep p-5 shadow-[0_25px_90px_rgba(0,0,0,0.45)] sm:p-7"
      >
        {/* Card texture */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(139,92,246,0.18),transparent_45%)]"
        />

        {/* Top bar */}
        <div className="relative mb-7 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-accent shadow-[0_0_12px_#d7ff65]" />

            <span className="text-[11px] font-bold tracking-[0.18em] text-accent">
              NOMIN8
            </span>
          </div>

          <span className="rounded-full border border-border px-3 py-1 text-xs text-text-muted">
            {finished ? "Game over" : `Round ${round + 1}/${questions.length}`}
          </span>
        </div>

        {/* Round progress */}
        <div className="mb-7 flex gap-1.5">
          {questions.map((_, index) => (
            <div
              key={index}
              className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                finished || index <= round ? "bg-primary" : "bg-border"
              }`}
            />
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {finished ? (
            <motion.div
              key="finished"
              initial={reduceMotion ? {} : { opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex min-h-[350px] flex-col items-center justify-center text-center"
            >
              <motion.div
                initial={reduceMotion ? {} : { scale: 0, rotate: -30 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{
                  type: "spring",
                  stiffness: 180,
                  damping: 12,
                }}
                className="mb-5 text-6xl"
              >
                👀
              </motion.div>

              <h3 className="font-heading text-3xl font-bold">
                The allegations are in.
              </h3>

              <p className="mt-3 max-w-[260px] text-sm text-text-muted">
                Some friendships may never recover from this.
              </p>

              <button
                type="button"
                onClick={restart}
                className="mt-7 rounded-xl bg-accent px-6 py-3 text-sm font-bold text-bg transition-transform hover:scale-105 active:scale-95"
              >
                Play again ↻
              </button>
            </motion.div>
          ) : (
            <motion.div
              key={round}
              initial={reduceMotion ? {} : { opacity: 0, x: 25 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduceMotion ? {} : { opacity: 0, x: -25 }}
              transition={{ duration: 0.25 }}
            >
              {/* Question */}
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary-light">
                {showResults
                  ? "The people have spoken."
                  : "Who's most likely to..."}
              </p>

              <h3 className="mb-6 min-h-[72px] font-heading text-2xl font-bold leading-tight text-text sm:text-3xl">
                {currentQuestion.question}
              </h3>

              {/* Players */}
              <div className="grid grid-cols-2 gap-3">
                {players.map((player, index) => {
                  const isSelected = selected === index;

                  const percentage = Math.round(
                    (currentQuestion.votes[index] / totalVotes) * 100,
                  );

                  return (
                    <motion.button
                      key={player.name}
                      type="button"
                      disabled={selected !== null}
                      onClick={() => castVote(index)}
                      whileHover={
                        reduceMotion || selected !== null
                          ? {}
                          : { y: -4, scale: 1.025 }
                      }
                      whileTap={reduceMotion ? {} : { scale: 0.95 }}
                      animate={
                        isSelected && !showResults && !reduceMotion
                          ? {
                              scale: [1, 1.07, 1],
                            }
                          : {}
                      }
                      className={`relative overflow-hidden rounded-2xl border p-3 text-left transition-[background-color,border-color] sm:p-4 ${
                        isSelected
                          ? "border-accent bg-accent/10"
                          : "border-border bg-surface hover:border-primary-light/70"
                      }`}
                      style={{
                        opacity:
                          selected !== null && !showResults && !isSelected
                            ? 0.55
                            : 1,
                      }}
                    >
                      {/* Animated result fill */}
                      {showResults && (
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${percentage}%` }}
                          transition={{
                            duration: reduceMotion ? 0 : 0.75,
                            ease: "easeOut",
                          }}
                          className="absolute bottom-0 left-0 top-0 bg-primary/20"
                        />
                      )}

                      <div className="relative z-10 flex items-center gap-2 sm:gap-3">
                        <span
                          style={{
                            backgroundColor: `${player.color}20`,
                            color: player.color,
                          }}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-heading text-sm font-bold sm:h-11 sm:w-11"
                        >
                          {player.initial}
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">
                            {player.name}
                          </span>

                          {showResults && (
                            <motion.span
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              transition={{ delay: 0.3 }}
                              className="block text-xs text-text-muted"
                            >
                              {currentQuestion.votes[index]} votes
                            </motion.span>
                          )}
                        </span>

                        {showResults ? (
                          <span className="text-xs font-bold text-primary-light sm:text-sm">
                            {percentage}%
                          </span>
                        ) : isSelected ? (
                          <span className="text-accent">✓</span>
                        ) : null}
                      </div>
                    </motion.button>
                  );
                })}
              </div>

              {/* Status / Next button */}
              <div
                aria-live="polite"
                className="mt-5 flex min-h-[48px] items-center justify-center"
              >
                <AnimatePresence mode="wait">
                  {showResults ? (
                    <motion.button
                      key="next"
                      type="button"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      onClick={nextRound}
                      className="w-full rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-primary-hover"
                    >
                      {round === questions.length - 1
                        ? "See what happened →"
                        : "Next question →"}
                    </motion.button>
                  ) : (
                    <motion.p
                      key={selected === null ? "choose" : "waiting"}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="text-center text-xs text-text-muted"
                    >
                      {selected === null
                        ? "Go on. Blame someone."
                        : "Collecting the other allegations..."}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <p className="relative mt-3 text-center text-[10px] uppercase tracking-widest text-text-subtle">
          Interactive demo · Fictional votes
        </p>
      </motion.div>

      {/* Sticker: top right */}
      <motion.div
        animate={
          reduceMotion
            ? {}
            : {
                y: [0, -8, 0],
                rotate: [8, 11, 8],
              }
        }
        transition={{
          duration: 4.5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute -right-3 top-16 z-20 hidden max-w-[150px] rounded-xl border border-accent/40 bg-accent px-4 py-3 font-heading text-xs font-bold leading-tight text-bg shadow-xl sm:block"
      >
        THE GROUP CHAT
        <br />
        IS NOT SAFE.
      </motion.div>

      {/* Sticker: bottom left */}
      <motion.div
        animate={
          reduceMotion
            ? {}
            : {
                y: [0, 8, 0],
                rotate: [-8, -12, -8],
              }
        }
        transition={{
          duration: 5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute -bottom-1 -left-2 z-20 hidden rounded-xl border border-pop-pink/50 bg-[#3a2139] px-4 py-3 text-xs font-bold text-pop-pink shadow-xl sm:block"
      >
        NO SNITCHING.
        <br />
        JUST VOTING.
      </motion.div>

      {/* Tiny floating dot */}
      <motion.div
        aria-hidden="true"
        animate={reduceMotion ? {} : { y: [0, -12, 0] }}
        transition={{
          duration: 3,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="absolute bottom-10 right-0 hidden h-4 w-4 rounded-full bg-pop-pink shadow-[0_0_20px_#ff79c6] sm:block"
      />
    </div>
  );
}

export default HomeGamePreview;
