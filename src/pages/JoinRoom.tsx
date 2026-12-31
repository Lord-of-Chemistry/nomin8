import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  Link,
  useNavigate,
  useParams,
} from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";

import {
  ensureAuthenticated,
  supabase,
} from "../lib/supabase";

import Header from "../components/Header";
import Footer from "../components/Footer";

function JoinRoom() {
  const { roomCode } = useParams();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();

  const [displayName, setDisplayName] = useState("");
  const [enteredRoomCode, setEnteredRoomCode] = useState(roomCode ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [joined, setJoined] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [roomId, setRoomId] = useState("");

  useEffect(() => {
    setEnteredRoomCode(roomCode ?? "");
  }, [roomCode]);

  const cleanCode = enteredRoomCode.trim().toUpperCase();
  const codeComplete = /^[A-F0-9]{8}$/.test(cleanCode);

  async function handleJoin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const cleanName = displayName.trim();

    if (cleanName.length < 2 || cleanName.length > 24) {
      setError("Your name must be between 2 and 24 characters.");
      return;
    }

    if (!/^[A-F0-9]{8}$/.test(cleanCode)) {
      setError("Enter a valid 8-character room code.");
      return;
    }

    setLoading(true);

    try {
      await ensureAuthenticated();

      const { data, error: joinError } = await supabase.rpc(
        "join_room",
        {
          p_room_code: cleanCode,
          p_display_name: cleanName,
        }
      );

      if (joinError) throw joinError;

      const result = Array.isArray(data) ? data[0] : data;

      if (!result) {
        throw new Error("Could not join this room.");
      }

      setRoomId(result.room_id);
      setGroupName(result.group_name);
      setJoined(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  const entrance = {
    hidden: {
      opacity: 0,
      y: reduceMotion ? 0 : 16,
    },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: reduceMotion ? 0 : 0.4,
      },
    },
  };

  const inputClass =
    "w-full rounded-xl border border-border bg-bg text-text outline-none transition-colors placeholder:text-text-subtle/60 focus:border-primary-light focus:ring-2 focus:ring-primary/20";

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg text-text">
      {/* Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -right-40 top-0 h-96 w-96 rounded-full bg-primary/15 blur-[120px]" />

        <div className="absolute -left-40 bottom-0 h-96 w-96 rounded-full bg-primary/10 blur-[120px]" />

        <div className="absolute bottom-0 right-1/4 h-64 w-64 rounded-full bg-pop-pink/5 blur-[100px]" />
      </div>

      <Header
        rightContent={
          <Link
            to="/"
            className="rounded-full border border-border px-3.5 py-2 text-xs font-semibold text-text-muted transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            ← Back home
          </Link>
        }
      />

      <main className="relative z-10 flex flex-1 items-center px-5 py-8 sm:px-8 sm:py-10 lg:px-12 xl:px-16">
        <section className="mx-auto grid w-full items-center gap-8 lg:grid-cols-[1fr_0.9fr] lg:gap-12 xl:gap-16">

          {/* Introduction */}
          <motion.div
            initial="hidden"
            animate="visible"
            variants={{
              hidden: {},
              visible: {
                transition: {
                  staggerChildren: reduceMotion ? 0 : 0.08,
                },
              },
            }}
          >
            <motion.div
              variants={entrance}
              className="inline-flex items-center gap-2 rounded-full border border-pop-pink/25 bg-pop-pink/10 px-3 py-1.5"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-pop-pink" />

              <span className="text-[10px] font-bold tracking-[0.14em] text-pop-pink">
                {roomCode
                  ? "YOU'VE BEEN SUMMONED."
                  : "THE MORE, THE MESSIER."}
              </span>
            </motion.div>

            <motion.h1
              variants={entrance}
              className="mt-5 font-heading text-[2.65rem] font-bold leading-[1.03] tracking-[-0.055em] sm:text-5xl xl:text-[3.8rem]"
            >
              Your people.
              <br />
              Your opinions.
              <br />

              <span className="relative inline-block text-primary-light">
                Your chaos.

                <motion.svg
                  aria-hidden="true"
                  viewBox="0 0 480 25"
                  fill="none"
                  preserveAspectRatio="none"
                  className="absolute -bottom-2 left-0 h-3 w-full overflow-visible"
                >
                  <motion.path
                    d="M4 19C120 4 320 1 475 14"
                    stroke="currentColor"
                    strokeWidth="6"
                    strokeLinecap="round"
                    initial={{
                      pathLength: reduceMotion ? 1 : 0,
                    }}
                    animate={{ pathLength: 1 }}
                    transition={{
                      duration: reduceMotion ? 0 : 0.7,
                      delay: reduceMotion ? 0 : 0.3,
                    }}
                  />
                </motion.svg>
              </span>
            </motion.h1>

            <motion.p
              variants={entrance}
              className="mt-5 text-sm leading-7 text-text-muted sm:text-base"
            >
              Someone gathered the group. Now it's your turn
              to find out what everyone really thinks.
            </motion.p>

            {/* Decorative invitation — desktop only */}
            <motion.div
              variants={entrance}
              className="relative mt-8 hidden w-[85%] lg:block"
            >
              <motion.div
                animate={
                  reduceMotion
                    ? {}
                    : {
                        y: [0, -6, 0],
                        rotate: [-2, 0, -2],
                      }
                }
                transition={{
                  duration: 5,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="relative overflow-hidden rounded-2xl border border-primary-light/25 bg-surface-deep p-6 shadow-xl"
              >
                <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-primary/20 blur-[50px]" />

                <div className="relative flex items-center justify-between">
                  <span className="text-[10px] font-bold tracking-[0.16em] text-primary-light">
                    NOMIN8 INVITATION
                  </span>

                  <svg
                    viewBox="0 0 40 40"
                    fill="none"
                    className="h-7 w-7 text-accent"
                    aria-hidden="true"
                  >
                    <path
                      d="M20 2V38M2 20H38M7 7L33 33M33 7L7 33"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                <p className="relative mt-6 font-heading text-xl font-bold sm:text-2xl">
                  You've been
                  <br />
                  <span className="text-pop-pink">
                    dragged into this.
                  </span>
                </p>

                <div className="relative mt-6 border-t border-dashed border-border pt-4">
                  <p className="text-[10px] font-bold tracking-widest text-text-subtle">
                    ADMISSION STATUS
                  </p>

                  <p className="mt-1.5 font-heading text-base font-bold text-accent">
                    Questionable company.
                  </p>
                </div>
              </motion.div>

              <motion.div
                animate={
                  reduceMotion
                    ? {}
                    : {
                        y: [0, 5, 0],
                        rotate: [6, 9, 6],
                      }
                }
                transition={{
                  duration: 4,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="absolute -right-3 -top-4 rounded-lg bg-accent px-3 py-2.5 shadow-xl"
              >
                <p className="font-heading text-[10px] font-bold text-bg">
                  GOOD LUCK.
                </p>

                <p className="text-[9px] font-semibold text-bg/70">
                  YOU'LL NEED IT.
                </p>
              </motion.div>
            </motion.div>
          </motion.div>

          {/* Join panel */}
          <motion.div
            initial={
              reduceMotion
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    y: 20,
                    rotate: 2,
                  }
            }
            animate={{
              opacity: 1,
              y: 0,
              rotate: 0,
            }}
            transition={{
              duration: reduceMotion ? 0 : 0.45,
              delay: reduceMotion ? 0 : 0.12,
            }}
            className="relative w-full"
          >
            <div className="absolute -right-1 -top-3 z-20 rotate-6 rounded-lg bg-primary px-3 py-1.5 shadow-lg sm:-right-3">
              <span className="font-heading text-[10px] font-bold text-white">
                {joined
                  ? "MISSION ACCEPTED"
                  : "YOU'RE INVITED"}
              </span>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-primary-light/25 bg-surface p-5 shadow-2xl shadow-black/25 sm:rounded-[24px] sm:p-7 lg:p-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(139,92,246,0.12),transparent_45%)]"
              />

              <AnimatePresence mode="wait" initial={false}>
                {!joined ? (
                  <motion.div
                    key="join"
                    initial={
                      reduceMotion ? {} : { opacity: 0, x: 10 }
                    }
                    animate={{ opacity: 1, x: 0 }}
                    exit={
                      reduceMotion
                        ? { opacity: 0 }
                        : { opacity: 0, x: -10 }
                    }
                    transition={{
                      duration: reduceMotion ? 0 : 0.2,
                    }}
                  >
                    <p className="text-[10px] font-bold tracking-[0.16em] text-primary-light">
                      YOUR INVITATION
                    </p>

                    <h2 className="mt-2 font-heading text-2xl font-bold sm:text-3xl">
                      Get in here
                      <span className="text-accent">.</span>
                    </h2>

                    <p className="mt-2 text-sm leading-6 text-text-muted">
                      Enter your details and prepare for the
                      allegations.
                    </p>

                    <form
                      onSubmit={handleJoin}
                      className="mt-6 flex flex-col gap-5"
                    >
                      {/* Room code */}
                      <div>
                        <div className="mb-2 flex items-center justify-between">
                          <label
                            htmlFor="roomCode"
                            className="text-xs font-semibold text-text-muted sm:text-sm"
                          >
                            Room code
                          </label>

                          <span className="text-[10px] font-bold tracking-wider text-text-subtle">
                            {enteredRoomCode.length}/8
                          </span>
                        </div>

                        <div className="relative">
                          <input
                            id="roomCode"
                            type="text"
                            value={enteredRoomCode}
                            onChange={(e) =>
                              setEnteredRoomCode(
                                e.target.value
                                  .toUpperCase()
                                  .replace(/[^A-F0-9]/g, "")
                                  .slice(0, 8)
                              )
                            }
                            placeholder="A1B2C3D4"
                            maxLength={8}
                            autoComplete="off"
                            spellCheck={false}
                            required
                            className={`${inputClass} h-16 border-primary-light/30 px-4 pr-12 font-heading text-xl font-bold uppercase tracking-[0.16em] focus:border-accent focus:ring-accent/10 sm:text-2xl`}
                          />

                          <AnimatePresence>
                            {codeComplete && (
                              <motion.svg
                                initial={
                                  reduceMotion
                                    ? {}
                                    : { opacity: 0, scale: 0.5 }
                                }
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0 }}
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-accent"
                                aria-hidden="true"
                              >
                                <path d="M5 12L10 17L20 7" />
                              </motion.svg>
                            )}
                          </AnimatePresence>
                        </div>

                        {/* Code progress */}
                        <div
                          aria-hidden="true"
                          className="mt-2.5 grid grid-cols-8 gap-1.5"
                        >
                          {Array.from(
                            { length: 8 },
                            (_, index) => (
                              <motion.div
                                key={index}
                                animate={{
                                  backgroundColor:
                                    index < enteredRoomCode.length
                                      ? "#D7FF65"
                                      : "#393348",
                                }}
                                transition={{
                                  duration: reduceMotion ? 0 : 0.2,
                                }}
                                className="h-1 rounded-full"
                              />
                            )
                          )}
                        </div>

                        <p className="mt-2 text-xs text-text-subtle">
                          Eight characters from your friend's
                          invitation.
                        </p>
                      </div>

                      {/* Display name */}
                      <div>
                        <div className="mb-2 flex items-center justify-between">
                          <label
                            htmlFor="displayName"
                            className="text-xs font-semibold text-text-muted sm:text-sm"
                          >
                            Your display name
                          </label>

                          <span className="text-[10px] tabular-nums text-text-subtle">
                            {displayName.length}/24
                          </span>
                        </div>

                        <input
                          id="displayName"
                          type="text"
                          value={displayName}
                          onChange={(e) =>
                            setDisplayName(e.target.value)
                          }
                          placeholder="What should we call you?"
                          maxLength={24}
                          autoComplete="nickname"
                          required
                          className={`${inputClass} h-12 px-4 text-sm`}
                        />
                      </div>

                      {/* Error */}
                      <AnimatePresence>
                        {error && (
                          <motion.p
                            role="alert"
                            initial={
                              reduceMotion
                                ? {}
                                : { opacity: 0, y: -4 }
                            }
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{
                              duration: reduceMotion ? 0 : 0.2,
                            }}
                            className="rounded-xl border border-error/25 bg-error/10 p-3 text-xs leading-5 text-error"
                          >
                            {error}
                          </motion.p>
                        )}
                      </AnimatePresence>

                      {/* Submit */}
                      <motion.button
                        type="submit"
                        disabled={loading}
                        whileHover={
                          reduceMotion || loading
                            ? {}
                            : { y: -2 }
                        }
                        whileTap={
                          reduceMotion || loading
                            ? {}
                            : { scale: 0.98 }
                        }
                        className="group flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-accent px-5 font-heading text-sm font-bold text-bg shadow-[0_6px_24px_rgba(215,255,101,0.15)] transition-shadow hover:shadow-[0_8px_30px_rgba(215,255,101,0.25)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {loading ? (
                          <>
                            <motion.span
                              animate={
                                reduceMotion
                                  ? {}
                                  : { rotate: 360 }
                              }
                              transition={{
                                duration: 1,
                                repeat: Infinity,
                                ease: "linear",
                              }}
                              className="h-4 w-4 rounded-full border-2 border-bg/30 border-t-bg"
                            />

                            Joining the room...
                          </>
                        ) : (
                          <>
                            Join the chaos

                            <svg
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="h-4 w-4 transition-transform group-hover:translate-x-1"
                              aria-hidden="true"
                            >
                              <path d="M5 12H19M12 5L19 12L12 19" />
                            </svg>
                          </>
                        )}
                      </motion.button>
                    </form>

                    <p className="mt-4 text-center text-[11px] text-text-subtle">
                      Your friends are probably judging already.
                    </p>
                  </motion.div>
                ) : (
                  /* Success */
                  <motion.div
                    key="success"
                    initial={
                      reduceMotion
                        ? {}
                        : { opacity: 0, y: 12 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: reduceMotion ? 0 : 0.3,
                    }}
                    aria-live="polite"
                    className="py-5 text-center"
                  >
                    <motion.div
                      initial={
                        reduceMotion
                          ? {}
                          : { scale: 0.7, rotate: -20 }
                      }
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{
                        type: "spring",
                        stiffness: 180,
                        damping: 14,
                        duration: reduceMotion ? 0 : undefined,
                      }}
                      className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-accent"
                    >
                      <svg
                        viewBox="0 0 48 48"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-8 w-8"
                        aria-hidden="true"
                      >
                        <circle cx="24" cy="24" r="19" />
                        <path d="M15 24L21 30L33 18" />
                      </svg>
                    </motion.div>

                    <p className="mt-5 text-[10px] font-bold tracking-[0.16em] text-primary-light">
                      YOU'RE OFFICIALLY IN.
                    </p>

                    <h2 className="mt-2 break-words font-heading text-2xl font-bold sm:text-3xl">
                      Welcome,
                      <br />

                      <span className="text-accent">
                        {displayName.trim()}.
                      </span>
                    </h2>

                    <p className="mt-4 break-words text-sm leading-6 text-text-muted">
                      You've joined
                      <br />

                      <span className="font-semibold text-text">
                        {groupName}
                      </span>

                      <br />

                      Let's see what your friends have to say.
                    </p>

                    <motion.button
                      type="button"
                      onClick={() =>
                        navigate(`/room/${roomId}/lobby`)
                      }
                      whileHover={
                        reduceMotion ? {} : { y: -2 }
                      }
                      whileTap={
                        reduceMotion ? {} : { scale: 0.98 }
                      }
                      className="group mt-7 flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-accent px-5 font-heading text-sm font-bold text-bg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
                    >
                      Enter the lobby

                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-4 w-4 transition-transform group-hover:translate-x-1"
                        aria-hidden="true"
                      >
                        <path d="M5 12H19M12 5L19 12L12 19" />
                      </svg>
                    </motion.button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

export default JoinRoom;