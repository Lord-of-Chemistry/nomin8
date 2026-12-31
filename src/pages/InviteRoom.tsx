import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";
import { supabase } from "../lib/supabase";
import Header from "../components/Header";
import Footer from "../components/Footer";

type Room = {
  id: string;
  group_name: string;
  room_code: string;
  participant_limit: number;
  status: string;
};

function InviteRoom() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();

  const [room, setRoom] = useState<Room | null>(null);
  const [participantCount, setParticipantCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [roomError, setRoomError] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [closing, setClosing] = useState(false);
  const [sharing, setSharing] = useState(false);

  // INITIAL ROOM DATA
  useEffect(() => {
    let active = true;

    async function fetchRoom() {
      if (!roomId) {
        setRoomError("Invalid room link.");
        setLoading(false);
        return;
      }

      const { data, error: fetchError } = await supabase
        .from("rooms")
        .select(
          "id, group_name, room_code, participant_limit, status"
        )
        .eq("id", roomId)
        .single();

      if (!active) return;

      if (fetchError) {
        setRoomError(fetchError.message);
        setLoading(false);
        return;
      }

      setRoom(data);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (user) {
        const { data: participant } = await supabase
          .from("participants")
          .select("role")
          .eq("room_id", roomId)
          .eq("user_id", user.id)
          .maybeSingle();

        if (!active) return;

        setIsAdmin(participant?.role === "admin");
      }

      const { count, error: countError } = await supabase
        .from("participants")
        .select("id", { count: "exact", head: true })
        .eq("room_id", roomId);

      if (!active) return;

      if (countError) {
        setRoomError(countError.message);
      } else {
        setParticipantCount(count ?? 0);
      }

      setLoading(false);
    }

    fetchRoom();

    return () => {
      active = false;
    };
  }, [roomId]);

  // LIVE PARTICIPANT COUNT
  useEffect(() => {
    if (!roomId) return;

    let active = true;

    async function refreshParticipantCount() {
      const { count, error } = await supabase
        .from("participants")
        .select("id", { count: "exact", head: true })
        .eq("room_id", roomId);

      if (active && !error) {
        setParticipantCount(count ?? 0);
      }
    }

    const channel = supabase
      .channel(`participants-${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "participants",
          filter: `room_id=eq.${roomId}`,
        },
        refreshParticipantCount
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          refreshParticipantCount();
        }
      });

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  // LIVE ROOM STATUS
  useEffect(() => {
    if (!roomId) return;

    const channel = supabase
      .channel(`room-status-${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "rooms",
          filter: `id=eq.${roomId}`,
        },
        (payload) => {
          setRoom((current) =>
            current
              ? {
                  ...current,
                  ...(payload.new as Partial<Room>),
                }
              : current
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  // AUTOMATIC NAVIGATION
  useEffect(() => {
    if (!room) return;

    if (room.status === "playing") {
      navigate(`/room/${room.id}/game`, {
        replace: true,
      });
      return;
    }

    if (
      room.status === "waiting" &&
      participantCount >= room.participant_limit
    ) {
      navigate(`/room/${room.id}/lobby`, {
        replace: true,
      });
    }
  }, [room, participantCount, navigate]);

  // COPY FEEDBACK
  useEffect(() => {
    if (!copied) return;

    const timeout = window.setTimeout(() => {
      setCopied(false);
    }, 2500);

    return () => window.clearTimeout(timeout);
  }, [copied]);

  async function handleCloseRoom() {
    if (!room || closing) return;

    const confirmed = window.confirm(
      "Are you sure you want to close this room? Nobody will be able to rejoin."
    );

    if (!confirmed) return;

    setClosing(true);
    setError("");

    try {
      const { error } = await supabase.rpc("close_room", {
        p_room_id: room.id,
      });

      if (error) throw error;

      setRoom((current) =>
        current
          ? { ...current, status: "closed" }
          : current
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not close room."
      );
    } finally {
      setClosing(false);
    }
  }

  const inviteLink = room
    ? `${window.location.origin}/join/${room.room_code}`
    : "";

  async function copyInviteLink() {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setError("");
    } catch {
      setError(
        "Could not copy the link. You can select it below and copy it manually."
      );
    }
  }

  async function shareInvite() {
    if (!room || sharing) return;

    if (!navigator.share) {
      await copyInviteLink();
      return;
    }

    setSharing(true);
    setError("");

    try {
      await navigator.share({
        title: `Join ${room.group_name} on Nomin8`,
        text: "Join my Nomin8 room using this invite link:",
        url: inviteLink,
      });
    } catch (err) {
      if (
        !(err instanceof Error) ||
        err.name !== "AbortError"
      ) {
        setError(
          "Sharing failed. Try copying the invite link instead."
        );
      }
    } finally {
      setSharing(false);
    }
  }

  const capacity = room
    ? Math.min(
        (participantCount / room.participant_limit) * 100,
        100
      )
    : 0;

  const spotsRemaining = room
    ? Math.max(
        room.participant_limit - participantCount,
        0
      )
    : 0;

  const pageVariants = {
    hidden: {
      opacity: 0,
      y: reduceMotion ? 0 : 14,
    },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: reduceMotion ? 0 : 0.4,
        staggerChildren: reduceMotion ? 0 : 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: {
      opacity: 0,
      y: reduceMotion ? 0 : 10,
    },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: reduceMotion ? 0 : 0.35,
      },
    },
  };

  const focusStyles =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg";

  const backLink = (
    <Link
      to="/"
      className={`inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-xs font-semibold text-text-muted transition hover:border-primary/50 hover:text-text ${focusStyles}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-3.5 w-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M19 12H5M12 19L5 12L12 5" />
      </svg>
      Home
    </Link>
  );

  // LOADING
  if (loading) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header rightContent={backLink} />

        <main className="flex flex-1 flex-col items-center justify-center gap-4 px-5">
          <motion.div
            animate={
              reduceMotion ? {} : { rotate: 360 }
            }
            transition={
              reduceMotion
                ? { duration: 0 }
                : {
                    duration: 1.2,
                    repeat: Infinity,
                    ease: "linear",
                  }
            }
            className="h-8 w-8 rounded-full border-2 border-border border-t-primary-light"
          />

          <p
            role="status"
            className="text-sm text-text-muted"
          >
            Getting your room ready...
          </p>
        </main>

        <Footer />
      </div>
    );
  }

  // CLOSED OR EXPIRED
  if (
    room &&
    ["closed", "expired"].includes(room.status)
  ) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header rightContent={backLink} />

        <main className="flex flex-1 items-center justify-center px-5 py-12">
          <motion.div
            initial={{
              opacity: 0,
              y: reduceMotion ? 0 : 12,
            }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-[440px] text-center"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-error/20 bg-error/10">
              <svg
                viewBox="0 0 48 48"
                className="h-8 w-8 text-error"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="24" cy="24" r="18" />
                <path d="M16 16L32 32M32 16L16 32" />
              </svg>
            </div>

            <h1 className="mt-5 font-heading text-3xl font-bold tracking-tight text-text">
              This party is over.
            </h1>

            <p className="mt-3 text-sm leading-6 text-text-muted">
              This room has been {room.status}.
              You'll need a new invitation to join
              another game.
            </p>

            <Link
              to="/"
              className={`mt-7 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-6 text-sm font-bold text-white transition hover:bg-primary-hover ${focusStyles}`}
            >
              Back to home
            </Link>
          </motion.div>
        </main>

        <Footer />
      </div>
    );
  }

  // INVALID ROOM
  if (!room || roomError) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header rightContent={backLink} />

        <main className="flex flex-1 items-center justify-center px-5 py-12">
          <div className="w-full max-w-[440px] text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-error">
              Something went wrong
            </p>

            <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight text-text">
              We couldn't find this room.
            </h1>

            <p className="mt-3 text-sm leading-6 text-text-muted">
              {roomError ||
                "The room may no longer exist."}
            </p>

            <Link
              to="/"
              className={`mt-7 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-6 text-sm font-bold text-white transition hover:bg-primary-hover ${focusStyles}`}
            >
              Back to home
            </Link>
          </div>
        </main>

        <Footer />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg">
      {/* BACKGROUND */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <motion.div
          animate={
            reduceMotion
              ? {}
              : { y: [0, 18, 0] }
          }
          transition={{
            duration: 12,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="absolute -left-40 top-24 h-80 w-80 rounded-full bg-primary/10 blur-[110px]"
        />

        <motion.div
          animate={
            reduceMotion
              ? {}
              : { y: [0, -18, 0] }
          }
          transition={{
            duration: 14,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="absolute -right-40 bottom-0 h-80 w-80 rounded-full bg-accent/5 blur-[110px]"
        />
      </div>

      <div className="relative z-10">
        <Header rightContent={backLink} />
      </div>

      <main className="relative z-10 flex flex-1 items-center px-4 py-7 sm:px-8 sm:py-9 lg:px-10">
        <motion.div
          variants={pageVariants}
          initial="hidden"
          animate="visible"
          className="mx-auto grid w-full max-w-[1080px] items-center gap-8 md:gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14"
        >
          {/* LEFT: INTRODUCTION */}
          <motion.section
            variants={itemVariants}
            className="relative"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/5 px-3 py-1.5">
              <motion.span
                animate={
                  reduceMotion
                    ? {}
                    : { opacity: [1, 0.4, 1] }
                }
                transition={{
                  duration: 2,
                  repeat: Infinity,
                }}
                className="h-1.5 w-1.5 rounded-full bg-accent"
              />

              <span className="text-[10px] font-semibold uppercase tracking-wider text-accent">
                Room created
              </span>
            </div>

            <h1 className="mt-5 font-heading text-[2.4rem] font-bold leading-[1.08] tracking-[-0.045em] text-text sm:text-5xl lg:text-[3rem]">
              Good decisions
              <br className="hidden sm:block" />
              <span className="relative mt-1 block text-primary-light">
                require witnesses.
                <svg
                  viewBox="0 0 300 12"
                  fill="none"
                  preserveAspectRatio="none"
                  className="absolute -bottom-1.5 left-0 h-2 w-[230px] sm:w-[285px]"
                  aria-hidden="true"
                >
                  <path
                    d="M3 8C75 1 220 1 297 7"
                    stroke="#D7FF65"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="mt-6 max-w-[370px] text-sm leading-6 text-text-muted sm:text-base sm:leading-7">
              Your room is ready. Get your people
              in here and let the group opinions do
              their thing.
            </p>

            {/* ROOM FLOW */}
            <div className="mt-7 grid gap-3 sm:max-w-[370px]">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary-light">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M10 13A4 4 0 0 0 16 13L19 10A4 4 0 0 0 13 4L11 6" />
                    <path d="M14 11A4 4 0 0 0 8 11L5 14A4 4 0 0 0 11 20L13 18" />
                  </svg>
                </div>

                <div>
                  <p className="text-xs font-bold text-text">
                    Drop the invite
                  </p>
                  <p className="mt-0.5 text-[11px] text-text-muted">
                    Share the link or room code.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-pop-pink/25 bg-pop-pink/10 text-pop-pink">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M16 21V19A4 4 0 0 0 12 15H8A4 4 0 0 0 4 19V21" />
                    <circle cx="10" cy="7" r="4" />
                    <path d="M20 8V14M17 11H23" />
                  </svg>
                </div>

                <div>
                  <p className="text-xs font-bold text-text">
                    Get everyone in
                  </p>
                  <p className="mt-0.5 text-[11px] text-text-muted">
                    Watch your room fill up live.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M9 18L15 12L9 6" />
                  </svg>
                </div>

                <div>
                  <p className="text-xs font-bold text-text">
                    Enter the lobby
                  </p>
                  <p className="mt-0.5 text-[11px] text-text-muted">
                    Pick up from there when you're ready.
                  </p>
                </div>
              </div>
            </div>

            {/* LIVE SUMMARY */}
            <div
              aria-live="polite"
              className="mt-7 flex items-center gap-3 border-t border-border pt-4 sm:max-w-[370px]"
            >
              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5 text-primary-light"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="9" cy="8" r="3" />
                  <path d="M3 20V18A4 4 0 0 1 7 14H11A4 4 0 0 1 15 18V20" />
                  <path d="M16 5A3 3 0 0 1 16 11M21 20V18A4 4 0 0 0 18 14" />
                </svg>

                <motion.span
                  animate={
                    reduceMotion
                      ? {}
                      : { scale: [1, 1.3, 1] }
                  }
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                  }}
                  className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-bg bg-accent"
                />
              </div>

              <div>
                <p className="text-sm font-bold text-text">
                  {participantCount} of{" "}
                  {room.participant_limit} players here
                </p>

                <p className="mt-0.5 text-[11px] text-text-muted">
                  {spotsRemaining === 0
                    ? "Everyone is in."
                    : `${spotsRemaining} ${
                        spotsRemaining === 1
                          ? "spot"
                          : "spots"
                      } left. The gang is loading.`}
                </p>
              </div>
            </div>
          </motion.section>

          {/* RIGHT: INVITATION CARD */}
          <motion.section
            variants={itemVariants}
            className="w-full"
          >
            <div className="overflow-hidden rounded-[22px] border border-border bg-surface shadow-2xl shadow-black/20">
              {/* CARD HEADER */}
              <div className="relative overflow-hidden border-b border-border px-4 py-4 sm:px-6 sm:py-5">
                <div
                  className="pointer-events-none absolute -right-8 -top-14 h-32 w-32 rounded-full border border-primary/15"
                  aria-hidden="true"
                />

                <div
                  className="pointer-events-none absolute -right-2 -top-8 h-24 w-24 rounded-full border border-primary/15"
                  aria-hidden="true"
                />

                <div className="relative flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-text-subtle">
                      The invitation
                    </p>

                    <h2 className="mt-1.5 break-words font-heading text-lg font-bold leading-tight text-text sm:text-xl">
                      {room.group_name}
                    </h2>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-success/20 bg-success/10 px-2.5 py-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-success" />
                    <span className="text-[10px] font-bold text-success">
                      Live
                    </span>
                  </div>
                </div>
              </div>

              {/* ROOM CODE */}
              <div className="px-4 pt-4 sm:px-6 sm:pt-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-text-muted">
                    Room code
                  </p>

                  <span className="text-[10px] text-text-subtle">
                    Small code. Big opinions.
                  </span>
                </div>

                <div className="relative mt-2 overflow-hidden rounded-xl border border-primary/25 bg-bg px-2 py-5 sm:py-6">
                  <div
                    className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full border border-primary/10"
                    aria-hidden="true"
                  />

                  <div
                    className="pointer-events-none absolute -bottom-12 -left-8 h-28 w-28 rounded-full border border-accent/10"
                    aria-hidden="true"
                  />

                  <p className="relative break-all text-center font-mono text-[clamp(1.5rem,7vw,2.35rem)] font-bold uppercase leading-tight tracking-[0.12em] text-primary-light sm:tracking-[0.2em]">
                    {room.room_code}
                  </p>

                  <div
                    className="relative mt-3 flex justify-center gap-1.5"
                    aria-hidden="true"
                  >
                    {room.room_code
                      .split("")
                      .map((_, index) => (
                        <motion.span
                          key={index}
                          initial={{
                            scaleX: reduceMotion ? 1 : 0,
                          }}
                          animate={{ scaleX: 1 }}
                          transition={{
                            delay: reduceMotion
                              ? 0
                              : 0.1 + index * 0.04,
                          }}
                          className="h-1 w-3 rounded-full bg-primary/45 sm:w-4"
                        />
                      ))}
                  </div>
                </div>

                {/* COPY AND SHARE */}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <motion.button
                    type="button"
                    whileTap={
                      reduceMotion
                        ? {}
                        : { scale: 0.97 }
                    }
                    onClick={copyInviteLink}
                    className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 py-2.5 text-xs font-bold transition-colors sm:text-sm ${focusStyles} ${
                      copied
                        ? "bg-success text-bg"
                        : "bg-primary text-white hover:bg-primary-hover"
                    }`}
                  >
                    <AnimatePresence
                      mode="wait"
                      initial={false}
                    >
                      {copied ? (
                        <motion.svg
                          key="check"
                          initial={{
                            scale: reduceMotion ? 1 : 0,
                          }}
                          animate={{ scale: 1 }}
                          exit={{
                            scale: reduceMotion ? 1 : 0,
                          }}
                          viewBox="0 0 24 24"
                          className="h-4 w-4 shrink-0"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M5 12L10 17L20 7" />
                        </motion.svg>
                      ) : (
                        <motion.svg
                          key="copy"
                          initial={{
                            scale: reduceMotion ? 1 : 0,
                          }}
                          animate={{ scale: 1 }}
                          exit={{
                            scale: reduceMotion ? 1 : 0,
                          }}
                          viewBox="0 0 24 24"
                          className="h-4 w-4 shrink-0"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <rect
                            x="8"
                            y="8"
                            width="12"
                            height="12"
                            rx="2"
                          />
                          <path d="M16 8V5A2 2 0 0 0 14 3H5A2 2 0 0 0 3 5V14A2 2 0 0 0 5 16H8" />
                        </motion.svg>
                      )}
                    </AnimatePresence>

                    <span aria-live="polite">
                      {copied ? "Link copied!" : "Copy link"}
                    </span>
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={
                      reduceMotion
                        ? {}
                        : { scale: 0.97 }
                    }
                    onClick={shareInvite}
                    disabled={sharing}
                    className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-surface-hover px-2 py-2.5 text-xs font-bold text-text transition hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${focusStyles}`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <circle cx="18" cy="5" r="3" />
                      <circle cx="6" cy="12" r="3" />
                      <circle cx="18" cy="19" r="3" />
                      <path d="M8.7 10.7L15.3 6.3M8.7 13.3L15.3 17.7" />
                    </svg>

                    {sharing ? "Sharing..." : "Share invite"}
                  </motion.button>
                </div>

                {/* MANUALLY SELECTABLE LINK */}
                <input
                  readOnly
                  aria-label="Invitation link"
                  value={inviteLink}
                  onFocus={(event) =>
                    event.currentTarget.select()
                  }
                  className={`mt-2.5 w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-center text-[10px] text-text-subtle transition hover:border-border focus:border-primary/40 focus:bg-bg focus:text-text focus:outline-none sm:text-[11px]`}
                />

                {error && (
                  <motion.p
                    initial={{
                      opacity: 0,
                      y: reduceMotion ? 0 : 4,
                    }}
                    animate={{ opacity: 1, y: 0 }}
                    role="alert"
                    className="mt-2 rounded-lg border border-error/20 bg-error/10 p-2.5 text-xs text-error"
                  >
                    {error}
                  </motion.p>
                )}
              </div>

              <div className="mx-4 my-4 border-t border-dashed border-border sm:mx-6" />

              {/* PARTICIPANT PROGRESS */}
              <div className="px-4 sm:px-6">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="font-heading text-sm font-bold text-text sm:text-base">
                      The gang is loading...
                    </p>

                    <p className="mt-1 text-[11px] text-text-muted">
                      Waiting for the usual suspects.
                    </p>
                  </div>

                  <p className="shrink-0 font-heading text-lg font-bold tabular-nums text-text">
                    {participantCount}
                    <span className="text-text-subtle">
                      /{room.participant_limit}
                    </span>
                  </p>
                </div>

                {/* PROGRESS BAR */}
                <div
                  role="progressbar"
                  aria-label="Room capacity"
                  aria-valuenow={Math.min(
                    participantCount,
                    room.participant_limit
                  )}
                  aria-valuemin={0}
                  aria-valuemax={room.participant_limit}
                  className="mt-3 h-2 overflow-hidden rounded-full bg-bg"
                >
                  <motion.div
                    initial={{
                      width: reduceMotion
                        ? `${capacity}%`
                        : 0,
                    }}
                    animate={{
                      width: `${capacity}%`,
                    }}
                    transition={{
                      duration: reduceMotion ? 0 : 0.55,
                      ease: "easeOut",
                    }}
                    className="h-full rounded-full bg-gradient-to-r from-primary to-accent"
                  />
                </div>

                {/* PLAYER SLOTS */}
                <div
                  className="mt-3 flex flex-wrap gap-1.5 sm:gap-2"
                  aria-label={`${participantCount} of ${room.participant_limit} player slots occupied`}
                >
                  {Array.from(
                    { length: room.participant_limit },
                    (_, index) => {
                      const occupied =
                        index < participantCount;

                      return (
                        <motion.div
                          key={index}
                          initial={false}
                          animate={{
                            scale: occupied ? 1 : 0.95,
                            opacity: occupied ? 1 : 0.65,
                          }}
                          transition={{
                            duration: reduceMotion ? 0 : 0.25,
                          }}
                          title={
                            occupied
                              ? `Player ${index + 1} joined`
                              : "Waiting for a player"
                          }
                          aria-hidden="true"
                          className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors duration-300 sm:h-9 sm:w-9 ${
                            occupied
                              ? "border-primary/45 bg-primary/15"
                              : "border-dashed border-border bg-bg"
                          }`}
                        >
                          {occupied ? (
                            <motion.svg
                              initial={{
                                scale: reduceMotion ? 1 : 0,
                              }}
                              animate={{ scale: 1 }}
                              transition={{
                                type: "spring",
                                stiffness: 350,
                                damping: 18,
                              }}
                              viewBox="0 0 24 24"
                              className="h-4 w-4 text-primary-light"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <circle cx="12" cy="8" r="3.5" />
                              <path d="M5 20C5 16.5 8 14 12 14S19 16.5 19 20" />
                            </motion.svg>
                          ) : (
                            <span className="h-1.5 w-1.5 rounded-full bg-text-subtle/50" />
                          )}
                        </motion.div>
                      );
                    }
                  )}
                </div>

                <div className="mt-2.5 flex justify-between text-[10px] text-text-subtle">
                  <span>{participantCount} joined</span>
                  <span>
                    {spotsRemaining} remaining
                  </span>
                </div>
              </div>

              {/* ACTIONS */}
              <div className="px-4 pb-5 pt-5 sm:px-6 sm:pb-6">
                <motion.button
                  type="button"
                  whileHover={
                    reduceMotion ? {} : { y: -2 }
                  }
                  whileTap={
                    reduceMotion
                      ? {}
                      : { scale: 0.98 }
                  }
                  onClick={() =>
                    navigate(
                      `/room/${room.id}/lobby`
                    )
                  }
                  className={`group flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-bold text-bg transition hover:brightness-95 ${focusStyles}`}
                >
                  Enter lobby

                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4 transition-transform group-hover:translate-x-1"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 12H19M12 5L19 12L12 19" />
                  </svg>
                </motion.button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleCloseRoom}
                    disabled={closing}
                    className={`mt-2 w-full rounded-xl px-4 py-2 text-[11px] font-semibold text-error/80 transition hover:bg-error/10 hover:text-error disabled:cursor-not-allowed disabled:opacity-50 ${focusStyles}`}
                  >
                    {closing
                      ? "Closing room..."
                      : "Close room"}
                  </button>
                )}
              </div>
            </div>

            <p className="mt-3 text-center text-[10px] tracking-wide text-text-subtle">
              Your people. Your room. Your chaos.
            </p>
          </motion.section>
        </motion.div>
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}

export default InviteRoom;