
import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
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

  const [room, setRoom] = useState<Room | null>(null);
  const [participantCount, setParticipantCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [closing, setClosing] = useState(false);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    let active = true;

    async function fetchRoom() {
      if (!roomId) {
        setError("Invalid room link.");
        setLoading(false);
        return;
      }

      const { data, error: roomError } = await supabase
        .from("rooms")
        .select("id, group_name, room_code, participant_limit, status")
        .eq("id", roomId)
        .single();

      if (!active) return;

      if (roomError) {
        setError(roomError.message);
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
        setError(countError.message);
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
        refreshParticipantCount,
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
          setRoom(payload.new as Room);
        },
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

  // Reset copied feedback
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
      "Are you sure you want to close this room? Nobody will be able to rejoin.",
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
        err instanceof Error ? err.message : "Could not close room.",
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

      try {
        await navigator.share({
          title: `Join ${room.group_name} on Nomin8`,
          text: `Join my Nomin8 room using this invite link:`,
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
    ? Math.min(
        (participantCount / room.participant_limit) * 100,
        100,
      )
    : 0;

  const spotsRemaining = room
    ? Math.max(room.participant_limit - participantCount, 0)
    : 0;

  const pageVariants = {
    hidden: { opacity: 0, y: 18 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.55,
        staggerChildren: 0.12,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 16 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.45 },
    },
  };

  // Loading
  if (loading) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header />
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
            className="h-9 w-9 rounded-full border-2 border-border border-t-primary-light"
          />
          <p className="text-sm text-text-muted">
            Loading your room...
          </p>
        </div>
        <Footer />
      </div>
    );
  }

  // Unavailable room
  if (room && ["closed", "expired"].includes(room.status)) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header />

        <main className="flex flex-1 items-center justify-center px-5 py-16">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-md text-center"
          >
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl border border-error/20 bg-error/10">
              <svg
                viewBox="0 0 48 48"
                className="h-10 w-10"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M15 15L33 33M33 15L15 33" className="text-error" />
                <circle cx="24" cy="24" r="18" className="text-error" />
              </svg>
            </div>

            <h1 className="mt-7 font-heading text-4xl font-bold text-text">
              Room unavailable.
            </h1>

            <p className="mt-3 text-text-muted">
              This room has been {room.status}. You'll need a new invitation
              to join another game.
            </p>

            <button
              onClick={() => navigate("/")}
              className="mt-8 rounded-xl bg-primary px-7 py-3 font-semibold text-white transition hover:bg-primary-hover"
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
  if (!room || error) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header />

        <main className="flex flex-1 items-center justify-center px-5 py-16">
          <div className="max-w-md text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-error">
              Error
            </p>

            <h1 className="mt-4 font-heading text-3xl font-bold text-text">
              We couldn't find this room.
            </h1>

            <p className="mt-3 text-sm text-text-muted">
              {error || "The room may no longer exist."}
            </p>

            <button
              onClick={() => navigate("/")}
              className="mt-7 rounded-xl bg-primary px-7 py-3 font-semibold text-white transition hover:bg-primary-hover"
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
          animate={{ y: [0, 24, 0], scale: [1, 1.08, 1] }}
          transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -left-48 top-32 h-[420px] w-[420px] rounded-full bg-primary/10 blur-[120px]"
        />

        <motion.div
          animate={{ y: [0, -30, 0], scale: [1, 1.12, 1] }}
          transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -right-48 bottom-0 h-[420px] w-[420px] rounded-full bg-accent/5 blur-[130px]"
        />

        <svg
          className="absolute right-[8%] top-32 hidden h-36 w-36 text-primary/20 sm:block"
          viewBox="0 0 144 144"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="72" cy="72" r="52" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 8" />
          <circle cx="72" cy="72" r="32" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="72" cy="72" r="7" fill="#D7FF65" />
          <path d="M72 8V28M72 116V136M8 72H28M116 72H136" stroke="currentColor" strokeWidth="1.5" />
        </svg>

        <svg
          className="absolute bottom-24 left-[5%] hidden h-20 w-20 text-accent/20 sm:block"
          viewBox="0 0 80 80"
          fill="none"
          aria-hidden="true"
        >
          <path d="M40 2L47 30L76 40L47 49L40 78L31 49L3 40L31 30L40 2Z" stroke="currentColor" strokeWidth="2" />
        </svg>
      </div>

      <Header />

      <main className="relative z-10 flex flex-1 items-center px-5 py-12 sm:px-8 lg:px-12 xl:px-16">
        <motion.div
          variants={pageVariants}
          initial="hidden"
          animate="visible"
          className="mx-auto grid w-full max-w-[1440px] items-center gap-14 lg:grid-cols-[1fr_0.9fr] lg:gap-20"
        >
          {/* Introduction */}
          <motion.section variants={itemVariants} className="relative">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-accent/20 bg-accent/5 px-4 py-2">
              <motion.span
                animate={{ opacity: [1, 0.4, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="h-2 w-2 rounded-full bg-accent"
              />
              <span className="text-xs font-semibold tracking-wide text-accent">
                Room created
              </span>
            </div>

            <h1 className="mt-8 max-w-2xl font-heading text-5xl font-bold leading-[1.08] tracking-tight text-text sm:text-6xl xl:text-7xl">
              Invite your
              <br />
              friends.
              <span className="relative mt-1 block text-primary-light">
                Let them vote.
                <svg
                  className="absolute -bottom-3 left-0 h-3 w-52"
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

            <p className="mt-8 max-w-lg text-base leading-relaxed text-text-muted sm:text-lg">
              Share your room link or code. Once everyone has joined, you can
              move on to the game.
            </p>

            {/* Abstract illustration */}
            <div className="relative mt-14 hidden h-48 max-w-lg sm:block">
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
                  animate={{ y: [0, -7, 0] }}
                  transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}
                >
                  <circle cx="70" cy="95" r="29" fill="#8B5CF6" />
                  <circle cx="70" cy="95" r="29" stroke="#A78BFA" strokeWidth="2" />
                  <path d="M57 104C59 96 81 96 83 104" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="70" cy="86" r="7" stroke="white" strokeWidth="2.5" />
                </motion.g>

                <motion.g
                  animate={{ y: [0, 8, 0] }}
                  transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                >
                  <circle cx="195" cy="43" r="24" fill="#D7FF65" />
                  <path d="M183 51C185 44 205 44 207 51" stroke="#171522" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="195" cy="36" r="6" stroke="#171522" strokeWidth="2.5" />
                </motion.g>

                <motion.g
                  animate={{ y: [0, -9, 0] }}
                  transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut" }}
                >
                  <circle cx="330" cy="95" r="29" fill="#FF79C6" />
                  <path d="M317 104C319 96 341 96 343 104" stroke="#171522" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="330" cy="86" r="7" stroke="#171522" strokeWidth="2.5" />
                </motion.g>

                <motion.g
                  animate={{ y: [0, 7, 0] }}
                  transition={{ duration: 3.3, repeat: Infinity, ease: "easeInOut" }}
                >
                  <circle cx="390" cy="95" r="20" fill="#75A7FF" />
                  <path d="M380 102C382 96 398 96 400 102" stroke="#171522" strokeWidth="2" strokeLinecap="round" />
                  <circle cx="390" cy="89" r="5" stroke="#171522" strokeWidth="2" />
                </motion.g>

                <motion.g
                  animate={{ rotate: [0, 12, -12, 0] }}
                  transition={{ duration: 6, repeat: Infinity }}
                  style={{ transformOrigin: "195px 143px" }}
                >
                  <rect x="179" y="127" width="32" height="32" rx="9" fill="#302B40" stroke="#8B5CF6" strokeWidth="1.5" />
                  <path d="M189 143H201M195 137V149" stroke="#D7FF65" strokeWidth="2" strokeLinecap="round" />
                </motion.g>

                <circle cx="260" cy="40" r="4" fill="#D7FF65" />
                <circle cx="270" cy="155" r="5" fill="#FF79C6" />
                <circle cx="120" cy="145" r="3" fill="#A78BFA" />
              </svg>
            </div>

            <div className="mt-12 flex items-center gap-4 border-t border-border pt-6">
              <div className="flex -space-x-2">
                {[0, 1, 2, 3].map((index) => (
                  <motion.div
                    key={index}
                    initial={{ scale: 0, x: -10 }}
                    animate={{ scale: 1, x: 0 }}
                    transition={{ delay: 0.5 + index * 0.1 }}
                    className={`h-9 w-9 rounded-full border-[3px] border-bg ${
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
                  {spotsRemaining} {spotsRemaining === 1 ? "spot" : "spots"} remaining
                </p>
              </div>
            </div>
          </motion.section>

          {/* Invitation panel */}
          <motion.section variants={itemVariants} className="relative w-full">
            <div className="overflow-hidden rounded-[28px] border border-border bg-surface shadow-2xl">
              {/* Card header */}
              <div className="relative overflow-hidden border-b border-border px-6 py-7 sm:px-8">
                <div className="absolute -right-10 -top-16 h-40 w-40 rounded-full border border-primary/20" />
                <div className="absolute -right-3 -top-9 h-28 w-28 rounded-full border border-primary/20" />

                <div className="relative flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-text-subtle">
                      Invitation
                    </p>
                    <h2 className="mt-2 break-words font-heading text-2xl font-bold text-text sm:text-3xl">
                      {room.group_name}
                    </h2>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 rounded-full border border-success/20 bg-success/10 px-3 py-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-success" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-success">
                      Active
                    </span>
                  </div>
                </div>
              </div>

              {/* Room code */}
              <div className="px-6 pt-7 sm:px-8">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-text-muted">
                    Room code
                  </p>
                  <span className="text-xs text-text-subtle">
                    Enter at join
                  </span>
                </div>

                <div className="relative mt-4 overflow-hidden rounded-2xl border border-primary/20 bg-bg px-4 py-8 sm:px-6">
                  <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full border border-primary/10" />
                  <div className="pointer-events-none absolute -bottom-14 -left-8 h-32 w-32 rounded-full border border-accent/10" />

                  <p className="relative text-center font-heading text-3xl font-bold tracking-[0.2em] text-primary-light sm:text-4xl">
                    {room.room_code}
                  </p>

                  <div className="relative mt-3 flex justify-center gap-1.5">
                    {room.room_code.split("").map((_, index) => (
                      <motion.span
                        key={index}
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{ delay: 0.15 + index * 0.04 }}
                        className="h-1 w-5 origin-center rounded-full bg-primary/40"
                      />
                    ))}
                  </div>
                </div>

                {/* Copy and share */}
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    onClick={copyInviteLink}
                    className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-bold transition-colors ${
                      copied
                        ? "bg-success text-bg"
                        : "bg-primary text-white hover:bg-primary-hover"
                    }`}
                  >
                    <AnimatePresence mode="wait">
                      {copied ? (
                        <motion.svg
                          key="check"
                          initial={{ scale: 0, rotate: -45 }}
                          animate={{ scale: 1, rotate: 0 }}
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
                    whileTap={{ scale: 0.97 }}
                    onClick={shareInvite}
                    disabled={sharing}
                    className="flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-hover px-4 py-3.5 text-sm font-bold text-text transition hover:border-primary/50 hover:bg-surface-hover disabled:opacity-60"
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

                <p className="mt-3 break-all text-center text-xs text-text-subtle">
                  {inviteLink}
                </p>
              </div>

              {/* Divider */}
              <div className="mx-6 my-7 border-t border-dashed border-border sm:mx-8" />

              {/* Participant progress */}
              <div className="px-6 sm:px-8">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="font-heading text-lg font-bold text-text">
                      Players
                    </p>
                    <p className="mt-1 text-xs text-text-muted">
                      Waiting for others to join
                    </p>
                  </div>

                  <p className="font-heading text-2xl font-bold tabular-nums text-text">
                    {participantCount}
                    <span className="text-text-subtle">
                      /{room.participant_limit}
                    </span>
                  </p>
                </div>

                <div
                  className="mt-5 h-2 overflow-hidden rounded-full bg-bg"
                  role="progressbar"
                  aria-label="Room capacity"
                  aria-valuenow={participantCount}
                  aria-valuemin={0}
                  aria-valuemax={room.participant_limit}
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${capacity}%` }}
                    transition={{ duration: 0.7, ease: "easeOut" }}
                    className="h-full rounded-full bg-gradient-to-r from-primary to-accent"
                  />
                </div>

                {/* Player slots */}
                <div className="mt-5 flex flex-wrap gap-2">
                  {Array.from(
                    { length: room.participant_limit },
                    (_, index) => {
                      const occupied = index < participantCount;

                      return (
                        <motion.div
                          key={index}
                          layout
                          initial={{ opacity: 0, scale: 0.7 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: index * 0.04 }}
                          className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                            occupied
                              ? "border-primary/40 bg-primary/15"
                              : "border-dashed border-border bg-bg"
                          }`}
                          aria-label={
                            occupied ? `Player ${index + 1} joined` : "Empty player slot"
                          }
                        >
                          {occupied ? (
                            <svg
                              viewBox="0 0 24 24"
                              className="h-5 w-5 text-primary-light"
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
                    },
                  )}
                </div>

                <div className="mt-3 flex justify-between text-xs text-text-subtle">
                  <span>{participantCount} joined</span>
                  <span>{spotsRemaining} remaining</span>
                </div>
              </div>

              {/* Actions */}
              <div className="px-6 pb-7 pt-7 sm:px-8 sm:pb-8">
                <motion.button
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => navigate(`/room/${room.id}/lobby`)}
                  className="flex w-full items-center justify-center gap-3 rounded-xl bg-accent px-5 py-4 font-bold text-bg transition hover:brightness-95"
                >
                  Enter lobby
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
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
                    className="mt-3 w-full rounded-xl border border-error/20 px-5 py-3 text-sm font-semibold text-error transition hover:bg-error/10 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {closing ? "Closing room..." : "Close room"}
                  </button>
                )}

                {error && (
                  <motion.p
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    role="alert"
                    className="mt-4 rounded-xl border border-error/20 bg-error/10 p-3 text-sm text-error"
                  >
                    {error}
                  </motion.p>
                )}
              </div>
            </div>

            <p className="mt-5 text-center text-xs text-text-subtle">
              Share the link or give your friends the room code.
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
