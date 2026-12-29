
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { supabase, ensureAuthenticated } from "../lib/supabase";
import Header from "../components/Header";
import Footer from "../components/Footer";

type Room = {
  id: string;
  group_name: string;
  room_code: string;
  participant_limit: number;
  status: string;
};

type Participant = {
  id: string;
  user_id: string;
  display_name: string;
  role: "admin" | "player";
};

const avatarStyles = [
  "bg-primary/20 text-primary-light",
  "bg-accent text-bg",
  "bg-pop-pink/20 text-pop-pink",
  "bg-pop-blue/20 text-pop-blue",
  "bg-pop-orange/20 text-pop-orange",
];

function Lobby() {
  const { roomId } = useParams();
  const navigate = useNavigate();

  const [room, setRoom] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const copyTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const inviteLink = room
    ? `${window.location.origin}/join/${room.room_code}`
    : "";

  async function copyInviteLink() {
    try {
      await navigator.clipboard.writeText(inviteLink);

      setCopied(true);
      setError("");

      if (copyTimeout.current) {
        clearTimeout(copyTimeout.current);
      }

      copyTimeout.current = setTimeout(() => {
        setCopied(false);
        copyTimeout.current = null;
      }, 2000);
    } catch {
      setError("Could not copy invitation link.");
    }
  }

  useEffect(() => {
    return () => {
      if (copyTimeout.current) {
        clearTimeout(copyTimeout.current);
      }
    };
  }, []);

  const loadLobby = useCallback(async () => {
    if (!roomId) {
      setError("Invalid room.");
      setLoading(false);
      return;
    }

    try {
      const user = await ensureAuthenticated();
      if (!user) throw new Error("Authentication required.");

      setCurrentUserId(user.id);

      const { data: roomData, error: roomError } = await supabase
        .from("rooms")
        .select("id, group_name, room_code, participant_limit, status")
        .eq("id", roomId)
        .single();

      if (roomError) throw roomError;

      const { data: participantData, error: participantError } =
        await supabase
          .from("participants")
          .select("id, user_id, display_name, role")
          .eq("room_id", roomId)
          .order("joined_at", { ascending: true });

      if (participantError) throw participantError;

      setRoom(roomData);
      setParticipants(participantData ?? []);

      if (roomData.status === "playing") {
        navigate(`/room/${roomId}/select-game`, { replace: true });
        return;
      }

      if (["closed", "expired", "finished"].includes(roomData.status)) {
        setError(`This room is ${roomData.status}.`);
      } else {
        setError("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load lobby.");
    } finally {
      setLoading(false);
    }
  }, [roomId, navigate]);

  useEffect(() => {
    loadLobby();

    if (!roomId) return;

    const channel = supabase
      .channel(`lobby-${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "participants",
          filter: `room_id=eq.${roomId}`,
        },
        () => loadLobby(),
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "rooms",
          filter: `id=eq.${roomId}`,
        },
        () => loadLobby(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId, loadLobby]);

  async function handleStartGame() {
    if (!room || starting) return;

    setStarting(true);
    setError("");

    try {
      const { error: startError } = await supabase.rpc("start_room", {
        p_room_id: room.id,
      });

      if (startError) throw startError;

      navigate(`/room/${roomId}/select-game`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start game.");
    } finally {
      setStarting(false);
    }
  }

  const isCurrentAdmin = participants.some(
    (p) => p.role === "admin" && p.user_id === currentUserId,
  );

  const participantCount = participants.length;
  const participantLimit = room?.participant_limit ?? 0;

  const capacity = participantLimit
    ? Math.min((participantCount / participantLimit) * 100, 100)
    : 0;

  const remainingSpots = Math.max(participantLimit - participantCount, 0);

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
          <p className="text-sm text-text-muted">Loading lobby...</p>
        </div>
        <Footer />
      </div>
    );
  }

  // Room not found
  if (!room) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header />

        <main className="flex flex-1 flex-col items-center justify-center px-5 text-center">
          <svg
            viewBox="0 0 64 64"
            className="h-16 w-16 text-error"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="32" cy="32" r="25" />
            <path d="M22 22L42 42M42 22L22 42" />
          </svg>

          <h1 className="mt-6 font-heading text-3xl font-bold text-text">
            Room not found.
          </h1>

          <p className="mt-3 text-sm text-text-muted">
            {error || "We couldn't find this room."}
          </p>

          <button
            onClick={() => navigate("/")}
            className="mt-7 rounded-xl bg-primary px-7 py-3 font-semibold text-white transition hover:bg-primary-hover"
          >
            Back home
          </button>
        </main>

        <Footer />
      </div>
    );
  }

  // Unavailable room
  if (["closed", "expired", "finished"].includes(room.status)) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header />

        <main className="flex flex-1 flex-col items-center justify-center px-5 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl border border-error/20 bg-error/10">
            <svg
              viewBox="0 0 48 48"
              className="h-9 w-9 text-error"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <circle cx="24" cy="24" r="18" />
              <path d="M17 17L31 31M31 17L17 31" />
            </svg>
          </div>

          <h1 className="mt-7 font-heading text-4xl font-bold text-text">
            This room is {room.status}.
          </h1>

          <p className="mt-3 text-text-muted">
            You can't enter this lobby anymore.
          </p>

          <button
            onClick={() => navigate("/")}
            className="mt-8 rounded-xl bg-primary px-7 py-3 font-semibold text-white transition hover:bg-primary-hover"
          >
            Back home
          </button>
        </main>

        <Footer />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg text-text">
      {/* Background decoration */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <motion.div
          animate={{ y: [0, 25, 0], scale: [1, 1.08, 1] }}
          transition={{ duration: 13, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -left-48 top-32 h-[420px] w-[420px] rounded-full bg-primary/10 blur-[130px]"
        />

        <motion.div
          animate={{ y: [0, -25, 0], scale: [1, 1.1, 1] }}
          transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -right-48 bottom-0 h-[420px] w-[420px] rounded-full bg-accent/5 blur-[130px]"
        />

        <svg
          viewBox="0 0 160 160"
          className="absolute right-[5%] top-32 hidden h-36 w-36 text-primary/20 sm:block"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="80" cy="80" r="62" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 7" />
          <circle cx="80" cy="80" r="40" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="80" cy="80" r="6" fill="#D7FF65" />
          <path d="M80 2V20M80 140V158M2 80H20M140 80H158" stroke="currentColor" strokeWidth="1.5" />
        </svg>

        <svg
          viewBox="0 0 80 80"
          className="absolute bottom-24 left-[4%] hidden h-20 w-20 text-accent/20 sm:block"
          fill="none"
          aria-hidden="true"
        >
          <path d="M40 3L48 30L77 40L48 49L40 77L31 49L3 40L31 30L40 3Z" stroke="currentColor" strokeWidth="2" />
        </svg>
      </div>

      <Header />

      <main className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-5 py-12 sm:px-8 lg:px-12 xl:px-16">
        {/* Heading */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-10 flex flex-col justify-between gap-7 lg:flex-row lg:items-end"
        >
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-accent/20 bg-accent/5 px-4 py-2">
              <motion.span
                animate={{ opacity: [1, 0.35, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="h-2 w-2 rounded-full bg-accent"
              />
              <span className="text-xs font-semibold tracking-wide text-accent">
                Waiting room
              </span>
            </div>

            <h1 className="mt-6 break-words font-heading text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              {room.group_name}
              <span className="text-primary-light">.</span>
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-relaxed text-text-muted sm:text-base">
              Everyone joins here before the game begins. Invite the rest of
              your group, then start when you're ready.
            </p>
          </div>

          <motion.button
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={copyInviteLink}
            className={`flex w-fit shrink-0 items-center gap-3 rounded-xl border px-5 py-3.5 text-sm font-semibold transition ${
              copied
                ? "border-success/30 bg-success/10 text-success"
                : "border-border bg-surface text-text hover:border-primary/50 hover:bg-surface-hover"
            }`}
          >
            {copied ? (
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
                <path d="M5 12L10 17L20 7" />
              </svg>
            ) : (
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
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <path d="M8.7 10.7L15.3 6.3M8.7 13.3L15.3 17.7" />
              </svg>
            )}
            {copied ? "Link copied" : "Invite friends"}
          </motion.button>
        </motion.div>

        {/* Main layout */}
        <div className="grid items-start gap-7 lg:grid-cols-[1fr_0.72fr] lg:gap-8">
          {/* Player roster */}
          <motion.section
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12 }}
            className="overflow-hidden rounded-[26px] border border-border bg-surface/90 shadow-xl"
          >
            <div className="border-b border-border p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary-light">
                    Player roster
                  </p>
                  <h2 className="mt-2 font-heading text-2xl font-bold sm:text-3xl">
                    Players
                  </h2>
                </div>

                <div className="rounded-xl border border-border bg-bg px-4 py-2.5 text-right">
                  <p className="font-heading text-2xl font-bold tabular-nums text-text">
                    {participantCount}
                    <span className="text-text-subtle">
                      /{participantLimit}
                    </span>
                  </p>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-text-muted">
                    Joined
                  </p>
                </div>
              </div>

              {/* Capacity */}
              <div className="mt-7">
                <div className="flex items-center justify-between text-xs text-text-muted">
                  <span>Room capacity</span>
                  <span>{Math.round(capacity)}%</span>
                </div>

                <div
                  className="mt-2.5 h-2 overflow-hidden rounded-full bg-bg"
                  role="progressbar"
                  aria-label="Room capacity"
                  aria-valuenow={participantCount}
                  aria-valuemin={0}
                  aria-valuemax={participantLimit}
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${capacity}%` }}
                    transition={{ duration: 0.7, ease: "easeOut" }}
                    className="h-full rounded-full bg-gradient-to-r from-primary to-accent"
                  />
                </div>

                <div className="mt-2.5 flex justify-between text-xs text-text-subtle">
                  <span>{participantCount} joined</span>
                  <span>{remainingSpots} spots available</span>
                </div>
              </div>
            </div>

            {/* Participants */}
            <div className="space-y-2.5 p-5 sm:p-7">
              <AnimatePresence initial={false}>
                {participants.map((participant, index) => {
                  const isYou = participant.user_id === currentUserId;
                  const isHost = participant.role === "admin";

                  return (
                    <motion.div
                      layout
                      key={participant.id}
                      initial={{ opacity: 0, y: 12, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.98 }}
                      transition={{ duration: 0.25, delay: index * 0.025 }}
                      className="group flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-bg/70 px-4 py-4 transition-colors hover:border-primary/30 hover:bg-bg sm:px-5"
                    >
                      <div className="flex min-w-0 items-center gap-4">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-heading text-lg font-bold ${
                            avatarStyles[index % avatarStyles.length]
                          }`}
                        >
                          {participant.display_name
                            .trim()
                            .charAt(0)
                            .toUpperCase()}
                        </div>

                        <div className="min-w-0">
                          <p className="truncate font-semibold text-text">
                            {participant.display_name}
                            {isYou && (
                              <span className="ml-2 text-[10px] font-bold uppercase tracking-wider text-primary-light">
                                You
                              </span>
                            )}
                          </p>
                          <p className="mt-1 text-xs text-text-muted">
                            {isHost ? "Room host" : "Player"}
                          </p>
                        </div>
                      </div>

                      {isHost && (
                        <span className="shrink-0 rounded-full border border-accent/20 bg-accent/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-accent">
                          Host
                        </span>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {/* Empty player slots */}
              {Array.from({ length: remainingSpots }, (_, index) => (
                <motion.div
                  layout
                  key={`empty-${index}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex items-center gap-4 rounded-2xl border border-dashed border-border px-4 py-4 sm:px-5"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-bg">
                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5 text-text-subtle"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="8" r="3.5" />
                      <path d="M5 20C5 16.5 8 14 12 14S19 16.5 19 20" />
                      <path d="M19 5V11M16 8H22" />
                    </svg>
                  </div>

                  <div>
                    <p className="text-sm font-medium text-text-muted">
                      Waiting for player
                    </p>
                    <p className="mt-1 text-xs text-text-subtle">
                      Empty slot
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.section>

          {/* Room controls */}
          <motion.aside
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.22 }}
            className="space-y-5"
          >
            <div className="relative overflow-hidden rounded-[26px] border border-border bg-surface p-6 shadow-xl sm:p-7">
              <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-primary/10" />
              <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full border border-primary/10" />

              <div className="relative">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary-light">
                  Room details
                </p>

                <h2 className="mt-3 font-heading text-2xl font-bold">
                  {room.group_name}
                </h2>

                <div className="mt-7 rounded-2xl border border-border bg-bg p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-widest text-text-subtle">
                      Room code
                    </p>

                    <button
                      type="button"
                      onClick={copyInviteLink}
                      aria-label="Copy invitation link"
                      className="rounded-lg p-2 text-text-muted transition hover:bg-surface hover:text-text"
                    >
                      {copied ? (
                        <svg
                          viewBox="0 0 24 24"
                          className="h-5 w-5 text-success"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M5 12L10 17L20 7" />
                        </svg>
                      ) : (
                        <svg
                          viewBox="0 0 24 24"
                          className="h-5 w-5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <rect x="8" y="8" width="12" height="12" rx="2" />
                          <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
                        </svg>
                      )}
                    </button>
                  </div>

                  <p className="mt-3 break-all font-heading text-3xl font-bold tracking-[0.16em] text-primary-light">
                    {room.room_code}
                  </p>

                  <p className="mt-3 break-all text-xs leading-relaxed text-text-subtle">
                    {inviteLink}
                  </p>
                </div>

                <motion.button
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={copyInviteLink}
                  className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold transition ${
                    copied
                      ? "bg-success text-bg"
                      : "border border-border bg-surface-hover text-text hover:border-primary/40"
                  }`}
                >
                  {copied ? (
                    <>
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
                        <path d="M5 12L10 17L20 7" />
                      </svg>
                      Link copied
                    </>
                  ) : (
                    <>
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
                        <circle cx="18" cy="5" r="3" />
                        <circle cx="6" cy="12" r="3" />
                        <circle cx="18" cy="19" r="3" />
                        <path d="M8.7 10.7L15.3 6.3M8.7 13.3L15.3 17.7" />
                      </svg>
                      Copy invitation link
                    </>
                  )}
                </motion.button>
              </div>
            </div>

            {/* Start game */}
            <div className="overflow-hidden rounded-[26px] border border-border bg-surface p-6 shadow-xl sm:p-7">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent/10 text-accent">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-6 w-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 3L14.5 9.5L21 12L14.5 14.5L12 21L9.5 14.5L3 12L9.5 9.5L12 3Z" />
                  </svg>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-text-subtle">
                    Game controls
                  </p>
                  <h3 className="mt-1 font-heading text-xl font-bold text-text">
                    {isCurrentAdmin ? "Start when ready" : "Waiting for host"}
                  </h3>
                </div>
              </div>

              {isCurrentAdmin ? (
                <>
                  <p className="mt-5 text-sm leading-relaxed text-text-muted">
                    Once everyone has joined, start the game and choose which
                    Nomin8 experience your group wants to play.
                  </p>

                  <motion.button
                    whileHover={participantCount >= 2 ? { y: -2 } : {}}
                    whileTap={participantCount >= 2 ? { scale: 0.98 } : {}}
                    onClick={handleStartGame}
                    disabled={participantCount < 2 || starting}
                    className="mt-7 flex w-full items-center justify-center gap-3 rounded-xl bg-accent px-5 py-4 font-bold text-bg transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100"
                  >
                    {starting ? (
                      <>
                        <motion.span
                          animate={{ rotate: 360 }}
                          transition={{
                            duration: 1,
                            repeat: Infinity,
                            ease: "linear",
                          }}
                          className="h-4 w-4 rounded-full border-2 border-bg/30 border-t-bg"
                        />
                        Starting...
                      </>
                    ) : (
                      <>
                        Start game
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
                      </>
                    )}
                  </motion.button>

                  <p className="mt-3 text-center text-xs text-text-subtle">
                    {participantCount < 2
                      ? "At least 2 players are required."
                      : `${participantCount} players are in the room.`}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-5 text-sm leading-relaxed text-text-muted">
                    The room host controls when the game begins. You can still
                    invite others while you wait.
                  </p>

                  <div className="mt-6 flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/10 px-4 py-4">
                    <motion.span
                      animate={{ opacity: [1, 0.3, 1] }}
                      transition={{ duration: 1.8, repeat: Infinity }}
                      className="h-2 w-2 rounded-full bg-primary-light"
                    />
                    <span className="text-sm font-medium text-primary-light">
                      Waiting for the host...
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Small room summary */}
            <div className="rounded-2xl border border-border bg-surface/60 p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-text-muted">Room status</span>
                <span className="flex items-center gap-2 text-xs font-semibold text-success">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" />
                  Active
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between gap-3">
                <span className="text-xs text-text-muted">Your role</span>
                <span className="text-xs font-semibold text-text">
                  {isCurrentAdmin ? "Host" : "Player"}
                </span>
              </div>
            </div>
          </motion.aside>
        </div>

        {error && (
          <motion.p
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            role="alert"
            className="mt-6 rounded-xl border border-error/20 bg-error/10 p-4 text-sm text-error"
          >
            {error}
          </motion.p>
        )}
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}

export default Lobby;
