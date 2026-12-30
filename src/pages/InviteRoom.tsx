import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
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

  // Initial room data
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
        .select("id, group_name, room_code, participant_limit, status")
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

  // Live participant count
  useEffect(() => {
    if (!roomId) return;

    async function refreshParticipantCount() {
      const { count, error } = await supabase
        .from("participants")
        .select("id", { count: "exact", head: true })
        .eq("room_id", roomId);

      if (!error) {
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
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  // Live room status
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
      ? { ...current, ...(payload.new as Partial<Room>) }
      : (payload.new as Room)
  );
}
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  // Automatic navigation
  useEffect(() => {
    if (!room) return;

    if (room.status === "playing") {
      navigate(`/room/${room.id}/game`, { replace: true });
      return;
    }

    if (
      room.status === "waiting" &&
      participantCount >= room.participant_limit
    ) {
      navigate(`/room/${room.id}/lobby`, { replace: true });
    }
  }, [room, participantCount, navigate]);

  // Copy feedback
  useEffect(() => {
    if (!copied) return;

    const timeout = window.setTimeout(() => {
      setCopied(false);
    }, 2500);

    return () => window.clearTimeout(timeout);
  }, [copied]);

  async function handleCloseRoom() {
    if (!room) return;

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

      setRoom({ ...room, status: "closed" });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not close room."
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
      setError("Could not copy the link. Please copy it manually.");
    }
  }

  async function shareInvite() {
    if (!room) return;

    if (navigator.share) {
      setSharing(true);
      setError("");

      try {
        await navigator.share({
          title: `Join ${room.group_name} on Nomin8`,
          text: "Join my Nomin8 room using this invite link:",
          url: inviteLink,
        });
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError("Sharing failed. Try copying the invite link instead.");
        }
      } finally {
        setSharing(false);
      }
    } else {
      await copyInviteLink();
    }
  }

  const capacity = room
    ? Math.min((participantCount / room.participant_limit) * 100, 100)
    : 0;

  const spotsRemaining = room
    ? Math.max(room.participant_limit - participantCount, 0)
    : 0;

  const pageVariants = {
    hidden: { opacity: 0, y: reduceMotion ? 0 : 16 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: reduceMotion ? 0 : 0.45,
        staggerChildren: reduceMotion ? 0 : 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: reduceMotion ? 0 : 12 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: reduceMotion ? 0 : 0.35 },
    },
  };

  const backLink = (
    <Link
      to="/"
      className="rounded-full border border-border px-3.5 py-2 text-xs font-semibold text-text-muted transition-colors hover:border-accent hover:text-accent"
    >
      ← Home
    </Link>
  );

  // Loading
  if (loading) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header rightContent={backLink} />

        <main className="flex flex-1 flex-col items-center justify-center gap-4">
          <motion.div
            animate={reduceMotion ? {} : { rotate: 360 }}
            transition={{
              duration: 1.2,
              repeat: Infinity,
              ease: "linear",
            }}
            className="h-8 w-8 rounded-full border-2 border-border border-t-primary-light"
          />
          <p className="text-sm text-text-muted">
            Getting your room ready...
          </p>
        </main>

        <Footer />
      </div>
    );
  }

  // Unavailable room
  if (room && ["closed", "expired"].includes(room.status)) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header rightContent={backLink} />

        <main className="flex flex-1 items-center justify-center px-5 py-12">
          <motion.div
            initial={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full text-center"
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
                <path d="M15 15L33 33M33 15L15 33" />
                <circle cx="24" cy="24" r="18" />
              </svg>
            </div>

            <h1 className="mt-6 font-heading text-3xl font-bold text-text sm:text-4xl">
              Room unavailable.
            </h1>

            <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-text-muted">
              This room has been {room.status}. You'll need a new invitation
              to join another game.
            </p>

            <button
              onClick={() => navigate("/")}
              className="mt-7 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white transition hover:bg-primary-hover"
            >
              Back to home
            </button>
          </motion.div>
        </main>

        <Footer />
      </div>
    );
  }

  // Invalid room
  if (!room || roomError) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header rightContent={backLink} />

        <main className="flex flex-1 items-center justify-center px-5 py-12">
          <div className="w-full text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-error">
              Something went wrong
            </p>

            <h1 className="mt-4 font-heading text-3xl font-bold text-text">
              We couldn't find this room.
            </h1>

            <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-text-muted">
              {roomError || "The room may no longer exist."}
            </p>

            <button
              onClick={() => navigate("/")}
              className="mt-7 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white transition hover:bg-primary-hover"
            >
              Back to home
            </button>
          </div>
        </main>

        <Footer />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg">
      {/* Ambient background */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <motion.div
          animate={
            reduceMotion
              ? {}
              : { y: [0, 18, 0], scale: [1, 1.06, 1] }
          }
          transition={{
            duration: 12,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="absolute -left-48 top-32 h-96 w-96 rounded-full bg-primary/10 blur-[120px]"
        />

        <motion.div
          animate={
            reduceMotion
              ? {}
              : { y: [0, -20, 0], scale: [1, 1.08, 1] }
          }
          transition={{
            duration: 14,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="absolute -right-48 bottom-0 h-96 w-96 rounded-full bg-accent/5 blur-[130px]"
        />

        <svg
          className="absolute right-[8%] top-32 hidden h-32 w-32 text-primary/20 sm:block"
          viewBox="0 0 144 144"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="72"
            cy="72"
            r="52"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="5 8"
          />
          <circle
            cx="72"
            cy="72"
            r="32"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <circle cx="72" cy="72" r="7" fill="#D7FF65" />
          <path
            d="M72 8V28M72 116V136M8 72H28M116 72H136"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      <div className="relative z-10">
        <Header rightContent={backLink} />
      </div>

      <main className="relative z-10 flex flex-1 items-center px-5 py-9 sm:px-8 sm:py-12 lg:px-12 xl:px-16">
        <motion.div
          variants={pageVariants}
          initial="hidden"
          animate="visible"
          className="mx-auto grid w-full max-w-[1280px] items-center gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14 xl:gap-20"
        >
          {/* Introduction */}
          <motion.section variants={itemVariants} className="relative">
            <div className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/5 px-3.5 py-2">
              <motion.span
                animate={
                  reduceMotion ? {} : { opacity: [1, 0.4, 1] }
                }
                transition={{ duration: 2, repeat: Infinity }}
                className="h-1.5 w-1.5 rounded-full bg-accent"
              />
              <span className="text-[10px] font-semibold tracking-wide text-accent">
                ROOM CREATED
              </span>
            </div>

            <h1 className="mt-6 font-heading text-[2.8rem] font-bold leading-[1.04] tracking-[-0.055em] text-text sm:text-5xl xl:text-[3.8rem]">
              Invite your
              <br />
              friends.
              <span className="relative mt-1 block text-primary-light">
                Let them vote.
                <svg
                  className="absolute -bottom-2 left-0 h-2.5 w-44 sm:w-52"
                  viewBox="0 0 208 12"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 8C53 2 154 2 205 7"
                    stroke="#D7FF65"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="mt-7 max-w-md text-sm leading-7 text-text-muted sm:text-base">
              Share your room link or code. Once everyone has joined,
              you can move on to the game.
            </p>

            {/* Abstract illustration */}
            <div className="relative mt-10 hidden h-40 sm:block">
              <svg
                viewBox="0 0 460 190"
                className="h-full w-full overflow-visible"
                fill="none"
                aria-label="Abstract illustration of connected players"
                role="img"
              >
                <path
                  d="M70 95C135 15 310 15 390 95C310 175 135 175 70 95Z"
                  stroke="#8B5CF6"
                  strokeOpacity=".35"
                  strokeWidth="1.5"
                  strokeDasharray="5 7"
                />

                <path
                  d="M125 95C180 45 275 45 330 95"
                  stroke="#D7FF65"
                  strokeOpacity=".5"
                  strokeWidth="1.5"
                />

                <motion.g
                  animate={reduceMotion ? {} : { y: [0, -6, 0] }}
                  transition={{
                    duration: 3.5,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                >
                  <circle cx="70" cy="95" r="29" fill="#8B5CF6" />
                  <circle
                    cx="70"
                    cy="95"
                    r="29"
                    stroke="#A78BFA"
                    strokeWidth="2"
                  />
                  <path
                    d="M57 104C59 96 81 96 83 104"
                    stroke="white"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="70"
                    cy="86"
                    r="7"
                    stroke="white"
                    strokeWidth="2.5"
                  />
                </motion.g>

                <motion.g
                  animate={reduceMotion ? {} : { y: [0, 7, 0] }}
                  transition={{
                    duration: 4,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                >
                  <circle cx="195" cy="43" r="24" fill="#D7FF65" />
                  <path
                    d="M183 51C185 44 205 44 207 51"
                    stroke="#171522"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="195"
                    cy="36"
                    r="6"
                    stroke="#171522"
                    strokeWidth="2.5"
                  />
                </motion.g>

                <motion.g
                  animate={reduceMotion ? {} : { y: [0, -7, 0] }}
                  transition={{
                    duration: 3.8,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                >
                  <circle cx="330" cy="95" r="29" fill="#FF79C6" />
                  <path
                    d="M317 104C319 96 341 96 343 104"
                    stroke="#171522"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="330"
                    cy="86"
                    r="7"
                    stroke="#171522"
                    strokeWidth="2.5"
                  />
                </motion.g>

                <motion.g
                  animate={reduceMotion ? {} : { y: [0, 6, 0] }}
                  transition={{
                    duration: 3.3,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                >
                  <circle cx="390" cy="95" r="20" fill="#75A7FF" />
                  <path
                    d="M380 102C382 96 398 96 400 102"
                    stroke="#171522"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="390"
                    cy="89"
                    r="5"
                    stroke="#171522"
                    strokeWidth="2"
                  />
                </motion.g>

                <motion.g
                  animate={
                    reduceMotion ? {} : { rotate: [0, 10, -10, 0] }
                  }
                  transition={{ duration: 6, repeat: Infinity }}
                  style={{ transformOrigin: "195px 143px" }}
                >
                  <rect
                    x="179"
                    y="127"
                    width="32"
                    height="32"
                    rx="9"
                    fill="#302B40"
                    stroke="#8B5CF6"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M189 143H201M195 137V149"
                    stroke="#D7FF65"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </motion.g>

                <circle cx="260" cy="40" r="4" fill="#D7FF65" />
                <circle cx="270" cy="155" r="5" fill="#FF79C6" />
                <circle cx="120" cy="145" r="3" fill="#A78BFA" />
              </svg>
            </div>

            {/* Participant summary */}
            <div className="mt-9 flex items-center gap-4 border-t border-border pt-5">
              <div className="flex -space-x-2">
                {[0, 1, 2, 3].map((index) => (
                  <motion.div
                    key={index}
                    initial={
                      reduceMotion ? {} : { scale: 0, x: -8 }
                    }
                    animate={{ scale: 1, x: 0 }}
                    transition={{
                      delay: reduceMotion ? 0 : 0.35 + index * 0.08,
                    }}
                    className={`h-8 w-8 rounded-full border-[3px] border-bg ${
                      index === 0
                        ? "bg-primary"
                        : index === 1
                          ? "bg-accent"
                          : index === 2
                            ? "bg-pop-pink"
                            : "bg-surface-hover"
                    }`}
                  />
                ))}
              </div>

              <div>
                <p className="text-sm font-semibold text-text">
                  {participantCount} of {room.participant_limit} players
                </p>
                <p className="text-xs text-text-muted">
                  {spotsRemaining}{" "}
                  {spotsRemaining === 1 ? "spot" : "spots"} remaining
                </p>
              </div>
            </div>
          </motion.section>

          {/* Invitation panel */}
          <motion.section variants={itemVariants} className="relative w-full">
            <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl shadow-black/25 sm:rounded-[24px]">
              {/* Card header */}
              <div className="relative overflow-hidden border-b border-border px-5 py-5 sm:px-7 sm:py-6">
                <div className="absolute -right-10 -top-16 h-40 w-40 rounded-full border border-primary/20" />
                <div className="absolute -right-3 -top-9 h-28 w-28 rounded-full border border-primary/20" />

                <div className="relative flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-text-subtle">
                      YOUR INVITATION
                    </p>

                    <h2 className="mt-2 break-words font-heading text-xl font-bold text-text sm:text-2xl">
                      {room.group_name}
                    </h2>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-success/20 bg-success/10 px-2.5 py-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-success" />
                    <span className="text-[9px] font-bold uppercase tracking-wider text-success">
                      Active
                    </span>
                  </div>
                </div>
              </div>

              {/* Room code */}
              <div className="px-5 pt-5 sm:px-7 sm:pt-6">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-text-muted">
                    ROOM CODE
                  </p>
                  <span className="text-[10px] text-text-subtle">
                    Enter this at join
                  </span>
                </div>

                <div className="relative mt-3 overflow-hidden rounded-xl border border-primary/20 bg-bg px-4 py-6 sm:py-7">
                  <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full border border-primary/10" />
                  <div className="pointer-events-none absolute -bottom-14 -left-8 h-32 w-32 rounded-full border border-accent/10" />

                  <p className="relative text-center font-heading text-3xl font-bold tracking-[0.2em] text-primary-light sm:text-4xl">
                    {room.room_code}
                  </p>

                  <div className="relative mt-3 flex justify-center gap-1.5">
                    {room.room_code.split("").map((_, index) => (
                      <motion.span
                        key={index}
                        initial={{ scaleY: reduceMotion ? 1 : 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{
                          delay: reduceMotion ? 0 : 0.1 + index * 0.04,
                        }}
                        className="h-1 w-4 origin-center rounded-full bg-primary/40"
                      />
                    ))}
                  </div>
                </div>

                {/* Copy and share */}
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <motion.button
                    whileTap={reduceMotion ? {} : { scale: 0.97 }}
                    onClick={copyInviteLink}
                    className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-3 text-xs font-bold transition-colors sm:text-sm ${
                      copied
                        ? "bg-success text-bg"
                        : "bg-primary text-white hover:bg-primary-hover"
                    }`}
                  >
                    <AnimatePresence mode="wait">
                      {copied ? (
                        <motion.svg
                          key="check"
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          exit={{ scale: 0 }}
                          viewBox="0 0 24 24"
                          className="h-4 w-4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M5 12L10 17L20 7" />
                        </motion.svg>
                      ) : (
                        <motion.svg
                          key="copy"
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          exit={{ scale: 0 }}
                          viewBox="0 0 24 24"
                          className="h-4 w-4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <rect x="8" y="8" width="12" height="12" rx="2" />
                          <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
                        </motion.svg>
                      )}
                    </AnimatePresence>
                    {copied ? "Copied!" : "Copy link"}
                  </motion.button>

                  <motion.button
                    whileTap={reduceMotion ? {} : { scale: 0.97 }}
                    onClick={shareInvite}
                    disabled={sharing}
                    className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-surface-hover px-3 py-3 text-xs font-bold text-text transition hover:border-primary/50 disabled:opacity-60 sm:text-sm"
                  >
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
                      <circle cx="18" cy="5" r="3" />
                      <circle cx="6" cy="12" r="3" />
                      <circle cx="18" cy="19" r="3" />
                      <path d="M8.7 10.7L15.3 6.3M8.7 13.3L15.3 17.7" />
                    </svg>
                    {sharing ? "Sharing..." : "Share invite"}
                  </motion.button>
                </div>

                <p className="mt-3 break-all text-center text-[10px] text-text-subtle">
                  {inviteLink}
                </p>

                {error && (
                  <motion.p
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    role="alert"
                    className="mt-3 rounded-lg border border-error/20 bg-error/10 p-2.5 text-xs text-error"
                  >
                    {error}
                  </motion.p>
                )}
              </div>

              <div className="mx-5 my-5 border-t border-dashed border-border sm:mx-7 sm:my-6" />

              {/* Participant progress */}
              <div className="px-5 sm:px-7">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="font-heading text-base font-bold text-text">
                      The group
                    </p>
                    <p className="mt-1 text-[11px] text-text-muted">
                      Waiting for everyone to arrive
                    </p>
                  </div>

                  <p className="font-heading text-xl font-bold tabular-nums text-text">
                    {participantCount}
                    <span className="text-text-subtle">
                      /{room.participant_limit}
                    </span>
                  </p>
                </div>

                <div
                  className="mt-4 h-2 overflow-hidden rounded-full bg-bg"
                  role="progressbar"
                  aria-label="Room capacity"
                  aria-valuenow={participantCount}
                  aria-valuemin={0}
                  aria-valuemax={room.participant_limit}
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${capacity}%` }}
                    transition={{
                      duration: reduceMotion ? 0 : 0.6,
                      ease: "easeOut",
                    }}
                    className="h-full rounded-full bg-gradient-to-r from-primary to-accent"
                  />
                </div>

                {/* Player slots */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {Array.from(
                    { length: room.participant_limit },
                    (_, index) => {
                      const occupied = index < participantCount;

                      return (
                        <motion.div
                          key={index}
                          layout={!reduceMotion}
                          initial={
                            reduceMotion
                              ? {}
                              : { opacity: 0, scale: 0.8 }
                          }
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{
                            delay: reduceMotion ? 0 : index * 0.025,
                          }}
                          className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                            occupied
                              ? "border-primary/40 bg-primary/15"
                              : "border-dashed border-border bg-bg"
                          }`}
                          aria-label={
                            occupied
                              ? `Player ${index + 1} joined`
                              : "Empty player slot"
                          }
                        >
                          {occupied ? (
                            <svg
                              viewBox="0 0 24 24"
                              className="h-4 w-4 text-primary-light"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <circle cx="12" cy="8" r="3.5" />
                              <path d="M5 20C5 16.5 8 14 12 14S19 16.5 19 20" />
                            </svg>
                          ) : (
                            <span className="h-1.5 w-1.5 rounded-full bg-text-subtle/50" />
                          )}
                        </motion.div>
                      );
                    }
                  )}
                </div>

                <div className="mt-3 flex justify-between text-[10px] text-text-subtle">
                  <span>{participantCount} joined</span>
                  <span>{spotsRemaining} remaining</span>
                </div>
              </div>

              {/* Actions */}
              <div className="px-5 pb-6 pt-6 sm:px-7 sm:pb-7">
                <motion.button
                  whileHover={reduceMotion ? {} : { y: -2 }}
                  whileTap={reduceMotion ? {} : { scale: 0.98 }}
                  onClick={() => navigate(`/room/${room.id}/lobby`)}
                  className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl bg-accent px-5 py-3.5 text-sm font-bold text-bg transition hover:brightness-95"
                >
                  Enter lobby
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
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
                    onClick={handleCloseRoom}
                    disabled={closing}
                    className="mt-2.5 w-full rounded-xl border border-error/20 px-5 py-2.5 text-xs font-semibold text-error transition hover:bg-error/10 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {closing ? "Closing room..." : "Close room"}
                  </button>
                )}
              </div>
            </div>

            <p className="mt-4 text-center text-[10px] text-text-subtle">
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