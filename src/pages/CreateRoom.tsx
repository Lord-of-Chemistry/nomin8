import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";

import Header from "../components/Header";
import Footer from "../components/Footer";
import Input from "../components/Input";
import { supabase, ensureAuthenticated } from "../lib/supabase";

function CreateRoom() {
  const navigate = useNavigate();
  const location = useLocation();
  const reduceMotion = useReducedMotion();

  const previousGame = location.state as {
    groupName?: string;
    displayName?: string;
    participantLimit?: number;
    questionCount?: number;
  } | null;

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [groupName, setGroupName] = useState(
    previousGame?.groupName ?? ""
  );

  const [displayName, setDisplayName] = useState(
    previousGame?.displayName ?? ""
  );

  const [participantLimit, setParticipantLimit] = useState(
    previousGame?.participantLimit ?? 3
  );

  const [questionCount, setQuestionCount] = useState(
    previousGame?.questionCount ?? 20
  );

  async function handleCreateRoom(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    setErrorMessage("");

    if (
      groupName.trim().length < 2 ||
      displayName.trim().length < 2
    ) {
      setErrorMessage(
        "Both names must contain at least 2 characters."
      );
      return;
    }

    try {
      setLoading(true);

      await ensureAuthenticated();

      const { data, error } = await supabase.rpc("create_room", {
        p_group_name: groupName.trim(),
        p_display_name: displayName.trim(),
        p_participant_limit: participantLimit,
        p_question_count: questionCount,
      });

      if (error) throw error;

      const room = Array.isArray(data) ? data[0] : data;

      if (!room?.room_id || !room?.room_code) {
        throw new Error(
          "Room creation returned an unexpected response."
        );
      }

      navigate(`/room/${room.room_id}/invite`, {
        state: {
          roomCode: room.room_code,
          groupName: groupName.trim(),
          participantLimit,
          questionCount,
        },
      });
    } catch (error) {
      console.error("Room creation failed:", error);

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  const entrance = {
    hidden: {
      opacity: 0,
      y: reduceMotion ? 0 : 25,
    },
    visible: {
      opacity: 1,
      y: 0,
    },
  };

  const selectClass =
    "h-14 w-full rounded-xl border border-border bg-bg px-4 text-sm font-semibold text-text outline-none transition-colors focus:border-primary-light focus:ring-2 focus:ring-primary/20";

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg text-text">

      {/* Atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -left-40 top-20 h-[450px] w-[450px] rounded-full bg-primary/15 blur-[130px]" />

        <div className="absolute -right-40 bottom-0 h-[500px] w-[500px] rounded-full bg-primary/15 blur-[140px]" />

        <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-pop-pink/5 blur-[100px]" />
      </div>

      <Header
        rightContent={
          <Link
            to="/"
            className="rounded-full border border-border px-4 py-2 text-xs font-semibold text-text-muted transition-colors hover:border-accent hover:text-accent sm:text-sm"
          >
            ← Back home
          </Link>
        }
      />

      <main className="relative z-10 flex flex-1 items-center px-6 py-14 sm:px-10 lg:px-16 xl:px-24">
        <section className="grid w-full items-center gap-14 lg:grid-cols-[1fr_0.85fr] xl:gap-24">

          {/* LEFT SIDE */}
          <motion.div
            initial="hidden"
            animate="visible"
            variants={{
              hidden: {},
              visible: {
                transition: {
                  staggerChildren: reduceMotion ? 0 : 0.12,
                },
              },
            }}
            className="relative"
          >
            <motion.div
              variants={entrance}
              className="inline-flex items-center gap-2 rounded-full border border-primary-light/25 bg-primary/10 px-4 py-2"
            >
              <motion.span
                animate={
                  reduceMotion
                    ? {}
                    : {
                        scale: [1, 1.35, 1],
                        opacity: [1, 0.5, 1],
                      }
                }
                transition={{
                  duration: 2,
                  repeat: Infinity,
                }}
                className="h-2 w-2 rounded-full bg-accent"
              />

              <span className="text-[10px] font-bold tracking-[0.18em] text-primary-light sm:text-xs">
                THE BAD IDEA STARTS HERE.
              </span>
            </motion.div>

            <motion.h1
              variants={entrance}
              className="mt-8 font-heading text-[clamp(3.4rem,7vw,7rem)] font-bold leading-[0.95] tracking-[-0.065em]"
            >
              Bring your
              <br />
              people
              <br />

              <span className="relative inline-block text-accent">
                together.
                <motion.svg
                  aria-hidden="true"
                  viewBox="0 0 450 25"
                  fill="none"
                  preserveAspectRatio="none"
                  className="absolute -bottom-3 left-0 h-4 w-full overflow-visible"
                >
                  <motion.path
                    d="M4 19C110 4 290 1 445 14"
                    stroke="currentColor"
                    strokeWidth="6"
                    strokeLinecap="round"
                    initial={{
                      pathLength: reduceMotion ? 1 : 0,
                    }}
                    animate={{ pathLength: 1 }}
                    transition={{
                      duration: reduceMotion ? 0 : 0.8,
                      delay: 0.5,
                    }}
                  />
                </motion.svg>
              </span>
            </motion.h1>

            <motion.p
              variants={entrance}
              className="mt-9 text-base leading-8 text-text-muted sm:text-lg"
            >
              One room. Your favourite people. Questionable
              decisions. Set things up and let the allegations
              begin.
            </motion.p>

            {/* Live room preview */}
            <motion.div
              variants={entrance}
              className="mt-10 rounded-2xl border border-border bg-surface-deep/80 p-5"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold tracking-widest text-text-subtle">
                    ROOM IN THE MAKING
                  </p>

                  <p className="mt-2 truncate font-heading text-lg font-bold">
                    {groupName.trim() || "The Usual Suspects"}
                  </p>
                </div>

                <motion.span
                  key={participantLimit}
                  initial={
                    reduceMotion
                      ? {}
                      : { scale: 0.7 }
                  }
                  animate={{ scale: 1 }}
                  className="rounded-xl bg-primary/15 px-4 py-2 font-heading text-sm font-bold text-primary-light"
                >
                  {participantLimit} players
                </motion.span>
              </div>

              <div className="mt-5 flex items-center gap-2">
                {Array.from(
                  {
                    length: Math.min(participantLimit, 8),
                  },
                  (_, index) => (
                    <motion.div
                      key={index}
                      initial={
                        reduceMotion
                          ? {}
                          : {
                              opacity: 0,
                              scale: 0,
                            }
                      }
                      animate={{
                        opacity: 1,
                        scale: 1,
                      }}
                      transition={{
                        type: "spring",
                        stiffness: 250,
                        damping: 18,
                      }}
                      className={`flex h-9 w-9 items-center justify-center rounded-full border text-xs font-bold ${
                        index === 0
                          ? "border-accent bg-accent text-bg"
                          : "border-border bg-surface text-text-muted"
                      }`}
                    >
                      {index === 0
                        ? (displayName.trim()[0]?.toUpperCase() ?? "Y")
                        : "?"}
                    </motion.div>
                  )
                )}

                {participantLimit > 8 && (
                  <span className="text-xs text-text-muted">
                    +{participantLimit - 8}
                  </span>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-border pt-4 text-xs">
                <span className="text-text-muted">
                  Maximum question count
                </span>

                <span className="font-bold text-accent">
                  {questionCount}
                </span>
              </div>
            </motion.div>

            <motion.div
              variants={entrance}
              className="mt-7 inline-block -rotate-3 rounded-xl bg-pop-pink px-4 py-3 shadow-lg"
            >
              <p className="font-heading text-sm font-bold text-bg">
                YOUR ROOM. YOUR RULES.
              </p>
            </motion.div>
          </motion.div>

          {/* RIGHT SIDE — FORM */}
          <motion.div
            initial={
              reduceMotion
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    y: 35,
                    rotate: 3,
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
              delay: reduceMotion ? 0 : 0.2,
            }}
            className="relative w-full"
          >
            <motion.div
              animate={
                reduceMotion
                  ? {}
                  : {
                      y: [0, -7, 0],
                      rotate: [6, 9, 6],
                    }
              }
              transition={{
                duration: 4,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="absolute -right-3 -top-4 z-20 rounded-xl bg-primary px-4 py-2 shadow-xl sm:-right-5"
            >
              <span className="font-heading text-xs font-bold text-white">
                CHAOS LOADING...
              </span>
            </motion.div>

            <div className="relative overflow-hidden rounded-[28px] border border-primary-light/25 bg-surface/95 p-6 shadow-2xl shadow-black/30 sm:p-8 lg:p-10">

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(139,92,246,0.15),transparent_45%)]"
              />

              <div className="relative flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold tracking-[0.2em] text-primary-light">
                    01 / THE SETUP
                  </p>

                  <h2 className="mt-3 font-heading text-3xl font-bold">
                    Room details
                    <span className="text-accent">.</span>
                  </h2>

                  <p className="mt-2 text-sm leading-6 text-text-muted">
                    Give your little gathering a name.
                  </p>
                </div>

                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 font-heading text-xl font-bold text-primary-light">
                  ✳
                </div>
              </div>

              <form
                onSubmit={handleCreateRoom}
                className="relative mt-8 flex flex-col gap-6"
              >
                <Input
                  label="Group Name"
                  placeholder="e.g. The Usual Suspects"
                  type="text"
                  name="groupName"
                  value={groupName}
                  onChange={setGroupName}
                />

                <Input
                  label="Your Display Name"
                  placeholder="What should your friends call you?"
                  type="text"
                  name="displayName"
                  value={displayName}
                  onChange={setDisplayName}
                />

                {/* Participants */}
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="participantLimit"
                    className="text-sm font-semibold text-text-muted"
                  >
                    Maximum participants
                  </label>

                  <select
                    id="participantLimit"
                    value={participantLimit}
                    onChange={(e) =>
                      setParticipantLimit(Number(e.target.value))
                    }
                    className={selectClass}
                  >
                    {Array.from(
                      { length: 19 },
                      (_, index) => index + 2
                    ).map((count) => (
                      <option key={count} value={count}>
                        {count} players
                      </option>
                    ))}
                  </select>

                  <p className="text-xs leading-5 text-text-subtle">
                    Includes you. Between 2 and 20 people.
                  </p>
                </div>

                {/* Questions */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-semibold text-text-muted">
                      Number of questions
                    </label>

                    <motion.span
                      key={questionCount}
                      initial={
                        reduceMotion
                          ? {}
                          : { scale: 1.3 }
                      }
                      animate={{ scale: 1 }}
                      className="font-heading text-sm font-bold text-accent"
                    >
                      {questionCount}
                    </motion.span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {[10, 20, 30, 40].map((count) => (
                      <motion.button
                        key={count}
                        type="button"
                        aria-pressed={questionCount === count}
                        onClick={() => setQuestionCount(count)}
                        whileTap={
                          reduceMotion ? {} : { scale: 0.94 }
                        }
                        className={`rounded-xl border px-2 py-3 font-heading text-sm font-bold transition-colors ${
                          questionCount === count
                            ? "border-accent bg-accent text-bg"
                            : "border-border bg-bg text-text-muted hover:border-primary-light hover:text-text"
                        }`}
                      >
                        {count}
                      </motion.button>
                    ))}
                  </div>

                  <p className="text-xs leading-5 text-text-subtle">
                    The maximum number of voting questions for
                    the original Nomin8 game.
                  </p>
                </div>

                {errorMessage && (
                  <motion.p
                    role="alert"
                    initial={
                      reduceMotion
                        ? {}
                        : { opacity: 0, x: -8 }
                    }
                    animate={{ opacity: 1, x: 0 }}
                    className="rounded-xl border border-error/25 bg-error/10 p-3 text-sm text-error"
                  >
                    {errorMessage}
                  </motion.p>
                )}

                <motion.button
                  type="submit"
                  disabled={loading}
                  whileHover={
                    reduceMotion || loading
                      ? {}
                      : { y: -4 }
                  }
                  whileTap={
                    reduceMotion || loading
                      ? {}
                      : { scale: 0.97 }
                  }
                  className="group flex h-14 w-full items-center justify-center gap-3 rounded-xl bg-accent px-6 font-heading text-sm font-bold text-bg shadow-[0_8px_30px_rgba(215,255,101,0.15)] transition-shadow hover:shadow-[0_12px_40px_rgba(215,255,101,0.3)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-bg/30 border-t-bg" />
                      Creating your room...
                    </>
                  ) : (
                    <>
                      Create your room
                      <span className="transition-transform group-hover:translate-x-1 group-hover:-translate-y-1">
                        ↗
                      </span>
                    </>
                  )}
                </motion.button>

                <p className="text-center text-[11px] text-text-subtle">
                  Every great story starts with a bad idea.
                </p>
              </form>
            </div>
          </motion.div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

export default CreateRoom;