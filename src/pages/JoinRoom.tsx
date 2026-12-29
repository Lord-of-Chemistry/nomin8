import { useState, useEffect } from "react";
import type { FormEvent } from "react";
import {
  useParams,
  useNavigate,
  Link,
} from "react-router-dom";

import {
  motion,
  AnimatePresence,
  useReducedMotion,
} from "motion/react";

import { supabase, ensureAuthenticated } from "../lib/supabase";
import Header from "../components/Header";
import Footer from "../components/Footer";

function JoinRoom() {
  const { roomCode } = useParams();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();

  const [displayName, setDisplayName] = useState("");
  const [enteredRoomCode, setEnteredRoomCode] = useState(
    roomCode ?? ""
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [joined, setJoined] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [roomId, setRoomId] = useState("");

  useEffect(() => {
    setEnteredRoomCode(roomCode ?? "");
  }, [roomCode]);

  async function handleJoin(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    setError("");

    const cleanName = displayName.trim();
    const cleanCode = enteredRoomCode.trim().toUpperCase();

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

      const { data, error: joinError } =
        await supabase.rpc("join_room", {
          p_room_code: cleanCode,
          p_display_name: cleanName,
        });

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
      y: reduceMotion ? 0 : 25,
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
        <div className="absolute -right-40 top-10 h-[500px] w-[500px] rounded-full bg-primary/20 blur-[140px]" />

        <div className="absolute -left-40 bottom-0 h-[450px] w-[450px] rounded-full bg-primary/15 blur-[130px]" />

        <div className="absolute bottom-0 right-1/4 h-72 w-72 rounded-full bg-pop-pink/10 blur-[100px]" />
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
          >
            <motion.div
              variants={entrance}
              className="inline-flex items-center gap-2 rounded-full border border-pop-pink/30 bg-pop-pink/10 px-4 py-2"
            >
              <span className="h-2 w-2 rounded-full bg-pop-pink" />

              <span className="text-[10px] font-bold tracking-[0.18em] text-pop-pink sm:text-xs">
                {roomCode
                  ? "YOU'VE BEEN SUMMONED."
                  : "THE MORE, THE MESSIER."}
              </span>
            </motion.div>

            <motion.h1
              variants={entrance}
              className="mt-8 font-heading text-[clamp(3.4rem,7vw,7rem)] font-bold leading-[0.95] tracking-[-0.065em]"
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
                  className="absolute -bottom-3 left-0 h-4 w-full overflow-visible"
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
              Someone gathered the group. Now it's your turn
              to find out what everyone really thinks.
            </motion.p>

            {/* Decorative invitation */}
            <motion.div
              variants={entrance}
              className="relative mt-10"
            >
              <motion.div
                animate={
                  reduceMotion
                    ? {}
                    : {
                        y: [0, -10, 0],
                        rotate: [-3, -1, -3],
                      }
                }
                transition={{
                  duration: 5,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="relative overflow-hidden rounded-3xl border border-primary-light/30 bg-surface-deep p-7 shadow-xl"
              >
                <div
                  aria-hidden="true"
                  className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-primary/20 blur-[60px]"
                />

                <div className="relative flex items-center justify-between">
                  <span className="text-xs font-bold tracking-[0.2em] text-primary-light">
                    NOMIN8 INVITATION
                  </span>

                  <span className="text-2xl text-accent">
                    ✳
                  </span>
                </div>

                <p className="relative mt-7 font-heading text-2xl font-bold">
                  You've been
                  <br />
                  <span className="text-pop-pink">
                    dragged into this.
                  </span>
                </p>

                <div className="relative mt-7 border-t border-dashed border-border pt-5">
                  <p className="text-[10px] font-bold tracking-widest text-text-subtle">
                    ADMISSION STATUS
                  </p>

                  <p className="mt-2 font-heading text-lg font-bold text-accent">
                    Questionable company.
                  </p>
                </div>
              </motion.div>

              <motion.div
                animate={
                  reduceMotion
                    ? {}
                    : {
                        y: [0, 7, 0],
                        rotate: [8, 11, 8],
                      }
                }
                transition={{
                  duration: 4,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="absolute -right-3 -top-5 rounded-xl bg-accent px-4 py-3 shadow-xl sm:-right-5"
              >
                <p className="font-heading text-xs font-bold text-bg">
                  GOOD LUCK.
                </p>

                <p className="text-[9px] font-semibold text-bg/70">
                  YOU'LL NEED IT.
                </p>
              </motion.div>
            </motion.div>
          </motion.div>

          {/* RIGHT SIDE */}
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
            <div className="absolute -right-3 -top-4 z-20 rotate-6 rounded-xl bg-primary px-4 py-2 shadow-xl sm:-right-5">
              <span className="font-heading text-xs font-bold text-white">
                {joined ? "MISSION ACCEPTED" : "YOU'RE INVITED"}
              </span>
            </div>

            <div className="relative overflow-hidden rounded-[28px] border border-primary-light/25 bg-surface/95 p-6 shadow-2xl shadow-black/30 sm:p-8 lg:p-10">

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(139,92,246,0.15),transparent_45%)]"
              />

              <AnimatePresence mode="wait" initial={false}>
                {!joined ? (
                  <motion.div
                    key="join"
                    initial={
                      reduceMotion
                        ? {}
                        : { opacity: 0, x: 15 }
                    }
                    animate={{ opacity: 1, x: 0 }}
                    exit={
                      reduceMotion
                        ? { opacity: 0 }
                        : { opacity: 0, x: -15 }
                    }
                  >
                    <p className="text-[10px] font-bold tracking-[0.2em] text-primary-light">
                      YOUR INVITATION
                    </p>

                    <h2 className="mt-3 font-heading text-3xl font-bold">
                      Get in here
                      <span className="text-accent">.</span>
                    </h2>

                    <p className="mt-2 text-sm leading-6 text-text-muted">
                      Enter your details and prepare for the
                      allegations.
                    </p>

                    <form
                      onSubmit={handleJoin}
                      className="mt-8 flex flex-col gap-7"
                    >
                      {/* Room code */}
                      <div>
                        <div className="mb-3 flex items-center justify-between">
                          <label
                            htmlFor="roomCode"
                            className="text-sm font-semibold text-text-muted"
                          >
                            Room code
                          </label>

                          <span className="text-[10px] font-bold tracking-widest text-text-subtle">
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
                            className="h-20 w-full rounded-2xl border border-primary-light/30 bg-bg px-5 pr-14 font-heading text-2xl font-bold uppercase tracking-[0.16em] text-text outline-none transition-all placeholder:text-text-subtle/60 focus:border-accent focus:ring-4 focus:ring-accent/10 sm:text-3xl"
                          />

                          <AnimatePresence>
                            {enteredRoomCode.length === 8 && (
                              <motion.span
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
                                exit={
                                  reduceMotion
                                    ? { opacity: 0 }
                                    : {
                                        opacity: 0,
                                        scale: 0,
                                      }
                                }
                                className="absolute right-5 top-1/2 -translate-y-1/2 text-xl font-bold text-accent"
                              >
                                ✓
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </div>

                        {/* Character progress */}
                        <div
                          aria-hidden="true"
                          className="mt-3 grid grid-cols-8 gap-1.5"
                        >
                          {Array.from(
                            { length: 8 },
                            (_, index) => (
                              <motion.div
                                key={index}
                                animate={{
                                  backgroundColor:
                                    index < enteredRoomCode.length
                                      ? "#d7ff65"
                                      : "#393348",
                                }}
                                transition={{ duration: 0.2 }}
                                className="h-1 rounded-full"
                              />
                            )
                          )}
                        </div>

                        <p className="mt-3 text-xs text-text-subtle">
                          Eight characters. Check your friend's
                          invitation.
                        </p>
                      </div>

                      {/* Name */}
                      <div>
                        <label
                          htmlFor="displayName"
                          className="mb-3 block text-sm font-semibold text-text-muted"
                        >
                          Your display name
                        </label>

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
                          className="h-14 w-full rounded-xl border border-border bg-bg px-4 text-sm text-text outline-none transition-all placeholder:text-text-subtle focus:border-primary-light focus:ring-2 focus:ring-primary/20"
                        />
                      </div>

                      <AnimatePresence>
                        {error && (
                          <motion.p
                            role="alert"
                            initial={
                              reduceMotion
                                ? {}
                                : {
                                    opacity: 0,
                                    y: -5,
                                  }
                            }
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="rounded-xl border border-error/25 bg-error/10 p-3 text-sm text-error"
                          >
                            {error}
                          </motion.p>
                        )}
                      </AnimatePresence>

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
                            Joining the room...
                          </>
                        ) : (
                          <>
                            Join the chaos
                            <span className="transition-transform group-hover:translate-x-1">
                              →
                            </span>
                          </>
                        )}
                      </motion.button>
                    </form>

                    <p className="mt-6 text-center text-[11px] text-text-subtle">
                      Your friends are probably judging already.
                    </p>
                  </motion.div>
                ) : (
                  /* SUCCESS */
                  <motion.div
                    key="success"
                    initial={
                      reduceMotion
                        ? {}
                        : { opacity: 0, y: 20 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    className="py-8 text-center"
                  >
                    <motion.div
                      initial={
                        reduceMotion
                          ? {}
                          : {
                              scale: 0,
                              rotate: -45,
                            }
                      }
                      animate={{
                        scale: 1,
                        rotate: 0,
                      }}
                      transition={{
                        type: "spring",
                        stiffness: 180,
                        damping: 12,
                      }}
                      className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl bg-accent/15 text-5xl text-accent"
                    >
                      ✳
                    </motion.div>

                    <p className="mt-7 text-[10px] font-bold tracking-[0.2em] text-primary-light">
                      YOU'RE OFFICIALLY IN.
                    </p>

                    <h2 className="mt-3 break-words font-heading text-3xl font-bold sm:text-4xl">
                      Welcome,
                      <br />
                      <span className="text-accent">
                        {displayName.trim()}.
                      </span>
                    </h2>

                    <p className="mt-5 text-sm leading-7 text-text-muted">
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
                        reduceMotion ? {} : { y: -4 }
                      }
                      whileTap={
                        reduceMotion ? {} : { scale: 0.97 }
                      }
                      className="group mt-9 flex h-14 w-full items-center justify-center gap-3 rounded-xl bg-accent px-6 font-heading text-sm font-bold text-bg"
                    >
                      Enter the lobby
                      <span className="transition-transform group-hover:translate-x-1">
                        →
                      </span>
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