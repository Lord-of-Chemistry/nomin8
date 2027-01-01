import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";

import {
  supabase,
  ensureAuthenticated,
} from "../lib/supabase";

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
  "bg-accent/15 text-accent",
  "bg-pop-pink/15 text-pop-pink",
  "bg-pop-blue/15 text-pop-blue",
  "bg-pop-orange/15 text-pop-orange",
];

const unavailableStatuses = [
  "closed",
  "expired",
  "finished",
];

function Lobby() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();

  const [room, setRoom] = useState<Room | null>(null);

  const [participants, setParticipants] = useState<
    Participant[]
  >([]);

  const [currentUserId, setCurrentUserId] = useState("");

  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const copyTimeout = useRef<
    ReturnType<typeof setTimeout> | null
  >(null);

  const requestId = useRef(0);

  const inviteLink = room
    ? `${window.location.origin}/join/${room.room_code}`
    : "";

  const loadLobby = useCallback(
    async (isActive: () => boolean) => {
      const request = ++requestId.current;

      if (!roomId) {
        setError("Invalid room.");
        setLoading(false);
        return;
      }

      try {
        const user = await ensureAuthenticated();

        if (!user) {
          throw new Error("Authentication required.");
        }

        const {
          data: roomData,
          error: roomError,
        } = await supabase
          .from("rooms")
          .select(
            "id, group_name, room_code, participant_limit, status",
          )
          .eq("id", roomId)
          .single();

        if (roomError) throw roomError;

        const {
          data: participantData,
          error: participantError,
        } = await supabase
          .from("participants")
          .select(
            "id, user_id, display_name, role",
          )
          .eq("room_id", roomId)
          .order("joined_at", {
            ascending: true,
          });

        if (participantError) {
          throw participantError;
        }

        if (
          !isActive() ||
          request !== requestId.current
        ) {
          return;
        }

        setCurrentUserId(user.id);
        setRoom(roomData);
        setParticipants(participantData ?? []);
        setError("");

        if (roomData.status === "playing") {
          navigate(
            `/room/${roomId}/select-game`,
            { replace: true },
          );
        }
      } catch (err) {
        if (
          !isActive() ||
          request !== requestId.current
        ) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Could not load the lobby.",
        );
      } finally {
        if (
          isActive() &&
          request === requestId.current
        ) {
          setLoading(false);
        }
      }
    },
    [roomId, navigate],
  );

  useEffect(() => {
    let active = true;

    const isActive = () => active;

    void loadLobby(isActive);

    if (!roomId) {
      return () => {
        active = false;
      };
    }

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
        () => {
          void loadLobby(isActive);
        },
      )

      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "rooms",
          filter: `id=eq.${roomId}`,
        },
        () => {
          void loadLobby(isActive);
        },
      )

      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [roomId, loadLobby]);

  useEffect(() => {
    return () => {
      if (copyTimeout.current) {
        clearTimeout(copyTimeout.current);
      }
    };
  }, []);

  async function copyInviteLink() {
    if (!inviteLink) return;

    try {
      await navigator.clipboard.writeText(
        inviteLink,
      );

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
      setError("Could not copy the invitation link.");
    }
  }

  const isCurrentAdmin = participants.some(
    (participant) =>
      participant.role === "admin" &&
      participant.user_id === currentUserId,
  );

  const participantCount = participants.length;

  const participantLimit =
    room?.participant_limit ?? 0;

  const remainingSpots = Math.max(
    participantLimit - participantCount,
    0,
  );

  const capacity = participantLimit
    ? Math.min(
        (participantCount / participantLimit) * 100,
        100,
      )
    : 0;

  const canStart =
    isCurrentAdmin &&
    participantCount >= 2 &&
    room?.status === "waiting" &&
    !starting;

  async function handleStartGame() {
    if (!room || !roomId || !canStart) return;

    setStarting(true);
    setError("");

    try {
      const { error: startError } =
        await supabase.rpc("start_room", {
          p_room_id: room.id,
        });

      if (startError) throw startError;

      navigate(`/room/${roomId}/select-game`, {
        replace: true,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not start the game.",
      );
    } finally {
      setStarting(false);
    }
  }

  const entrance = reduceMotion
    ? { opacity: 1 }
    : { opacity: 1, y: 0 };

  const hidden = reduceMotion
    ? { opacity: 0 }
    : { opacity: 0, y: 12 };

  // LOADING

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header />

        <main className="flex flex-1 flex-col items-center justify-center gap-4 px-5">
          <motion.div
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
            className="h-8 w-8 rounded-full border-2 border-border border-t-primary-light"
          />

          <p className="text-sm text-text-muted">
            Getting the group together...
          </p>
        </main>

        <Footer />
      </div>
    );
  }

  // ROOM NOT FOUND

  if (!room) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header />

        <main className="flex flex-1 flex-col items-center justify-center px-5 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-error/20 bg-error/10 text-error">
            <svg
              viewBox="0 0 24 24"
              className="h-8 w-8"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M9 9L15 15M15 9L9 15" />
            </svg>
          </div>

          <h1 className="mt-5 font-heading text-3xl font-bold">
            Room not found.
          </h1>

          <p className="mt-2 text-sm text-text-muted">
            {error || "This room doesn't exist."}
          </p>

          <button
            type="button"
            onClick={() => navigate("/")}
            className="mt-6 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white transition hover:bg-primary-hover"
          >
            Back home
          </button>
        </main>

        <Footer />
      </div>
    );
  }

  // UNAVAILABLE ROOM

  if (unavailableStatuses.includes(room.status)) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header />

        <main className="flex flex-1 flex-col items-center justify-center px-5 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-error/20 bg-error/10 text-error">
            <svg
              viewBox="0 0 24 24"
              className="h-8 w-8"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M9 9L15 15M15 9L9 15" />
            </svg>
          </div>

          <h1 className="mt-5 font-heading text-3xl font-bold">
            This room is {room.status}.
          </h1>

          <p className="mt-2 text-sm text-text-muted">
            This lobby is no longer available.
          </p>

          <button
            type="button"
            onClick={() => navigate("/")}
            className="mt-6 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white transition hover:bg-primary-hover"
          >
            Back home
          </button>
        </main>

        <Footer />
      </div>
    );
  }

  // MAIN LOBBY

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg text-text">

      {/* BACKGROUND */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -left-32 top-20 h-80 w-80 rounded-full bg-primary/10 blur-[110px]" />

        <div className="absolute -right-32 top-80 h-80 w-80 rounded-full bg-accent/5 blur-[110px]" />

        <svg
          viewBox="0 0 120 120"
          fill="none"
          className="absolute right-[6%] top-28 hidden h-28 w-28 text-primary/15 lg:block"
        >
          <circle
            cx="60"
            cy="60"
            r="46"
            stroke="currentColor"
            strokeDasharray="4 6"
          />

          <circle
            cx="60"
            cy="60"
            r="28"
            stroke="currentColor"
          />

          <circle
            cx="60"
            cy="60"
            r="4"
            fill="#D7FF65"
          />

          <path
            d="M60 0V14M60 106V120M0 60H14M106 60H120"
            stroke="currentColor"
          />
        </svg>
      </div>

      <Header />

      <main className="relative z-10 mx-auto flex w-full flex-1 flex-col px-5 py-8 sm:px-8 lg:px-12 xl:px-16">

        {/* HEADING */}

        <motion.div
          initial={hidden}
          animate={entrance}
          transition={{ duration: 0.35 }}
          className="mb-7 flex flex-col justify-between gap-5 lg:flex-row lg:items-end"
        >
          <div className="min-w-0">

            <div className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/5 px-3 py-1.5">
              <span className="relative flex h-2 w-2">

                {!reduceMotion && (
                  <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-40" />
                )}

                <span className="relative h-2 w-2 rounded-full bg-accent" />
              </span>

              <span className="text-[11px] font-semibold text-accent">
                Waiting room
              </span>
            </div>

            <h1 className="mt-4 break-words font-heading text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              {room.group_name}
              <span className="text-primary-light">.</span>
            </h1>

            <p className="mt-2 text-sm leading-relaxed text-text-muted">
              The group's getting together. The chaos can wait.
            </p>
          </div>

          <div className="flex w-fit items-center gap-3 rounded-xl border border-border bg-surface/70 px-4 py-3">

            <div className="flex -space-x-2">
              {participants
                .slice(0, 4)
                .map((participant, index) => (
                  <motion.div
                    key={participant.id}
                    initial={
                      reduceMotion
                        ? { opacity: 0 }
                        : { opacity: 0, scale: 0.6 }
                    }
                    animate={{
                      opacity: 1,
                      scale: 1,
                    }}
                    className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-surface text-xs font-bold ${
                      avatarStyles[
                        index % avatarStyles.length
                      ]
                    }`}
                  >
                    {participant.display_name
                      .trim()
                      .charAt(0)
                      .toUpperCase()}
                  </motion.div>
                ))}
            </div>

            <div className="text-xs">
              <p className="font-semibold text-text">
                {participantCount}{" "}
                {participantCount === 1
                  ? "person"
                  : "people"}{" "}
                here
              </p>

              <p className="mt-0.5 text-text-subtle">
                {remainingSpots === 0
                  ? "Everyone's in."
                  : `${remainingSpots} spots left`}
              </p>
            </div>
          </div>
        </motion.div>

        {/* MAIN GRID */}

        <div className="grid items-start gap-5 lg:grid-cols-[1.45fr_1fr]">

          {/* PARTICIPANTS */}

          <motion.section
            initial={hidden}
            animate={entrance}
            transition={{
              duration: 0.4,
              delay: reduceMotion ? 0 : 0.08,
            }}
            className="overflow-hidden rounded-3xl border border-border bg-surface/90"
          >
            <div className="border-b border-border p-5 sm:p-6">

              <div className="flex items-center justify-between gap-3">

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary-light">
                    The people
                  </p>

                  <h2 className="mt-1 font-heading text-xl font-bold sm:text-2xl">
                    Who's here?
                  </h2>
                </div>

                <div className="rounded-xl border border-border bg-bg px-3 py-2">
                  <span className="font-heading text-xl font-bold tabular-nums">
                    {participantCount}
                  </span>

                  <span className="text-sm text-text-subtle">
                    /{participantLimit}
                  </span>
                </div>
              </div>

              {/* CAPACITY BAR */}

              <div className="mt-5">

                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="text-text-muted">
                    Room capacity
                  </span>

                  <span className="font-semibold text-text">
                    {Math.round(capacity)}%
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-label="Room capacity"
                  aria-valuemin={0}
                  aria-valuemax={participantLimit}
                  aria-valuenow={Math.min(
                    participantCount,
                    participantLimit,
                  )}
                  className="h-1.5 overflow-hidden rounded-full bg-bg"
                >
                  <motion.div
                    initial={
                      reduceMotion
                        ? false
                        : { width: 0 }
                    }
                    animate={{
                      width: `${capacity}%`,
                    }}
                    transition={{ duration: 0.4 }}
                    className="h-full rounded-full bg-gradient-to-r from-primary via-primary-light to-accent"
                  />
                </div>
              </div>
            </div>

            {/* PLAYER TILES */}

            <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">

              <AnimatePresence initial={false}>

                {participants.map(
                  (participant, index) => {
                    const isYou =
                      participant.user_id ===
                      currentUserId;

                    const isHost =
                      participant.role === "admin";

                    return (
                      <motion.div
                        layout={!reduceMotion}
                        key={participant.id}
                        initial={
                          reduceMotion
                            ? { opacity: 0 }
                            : {
                                opacity: 0,
                                scale: 0.92,
                                y: 8,
                              }
                        }
                        animate={{
                          opacity: 1,
                          scale: 1,
                          y: 0,
                        }}
                        exit={
                          reduceMotion
                            ? { opacity: 0 }
                            : {
                                opacity: 0,
                                scale: 0.94,
                              }
                        }
                        transition={{ duration: 0.25 }}
                        className={`group relative overflow-hidden rounded-2xl border p-4 transition-colors ${
                          isYou
                            ? "border-primary/40 bg-primary/5"
                            : "border-border bg-bg/60 hover:border-primary/30"
                        }`}
                      >

                        {/* HOST MARKER */}

                        {isHost && (
                          <span className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-lg bg-accent/15 text-accent">

                            <svg
                              viewBox="0 0 24 24"
                              className="h-4 w-4"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M3 6L7 10L12 4L17 10L21 6L19 19H5L3 6Z" />
                              <path d="M5 19H19" />
                            </svg>

                            <span className="sr-only">
                              Host
                            </span>
                          </span>
                        )}

                        {/* AVATAR */}

                        <div
                          className={`flex h-11 w-11 items-center justify-center rounded-xl font-heading text-lg font-bold ${
                            avatarStyles[
                              index % avatarStyles.length
                            ]
                          }`}
                        >
                          {participant.display_name
                            .trim()
                            .charAt(0)
                            .toUpperCase()}
                        </div>

                        {/* NAME */}

                        <div className="mt-3 flex min-w-0 items-center gap-1.5">

                          <p className="min-w-0 truncate text-sm font-semibold">
                            {participant.display_name}
                          </p>

                          {isYou && (
                            <span className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-primary-light">
                              You
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-[11px] text-text-subtle">
                          {isHost
                            ? "The host"
                            : "In the room"}
                        </p>

                        {/* JOINED INDICATOR */}

                        <span className="absolute bottom-4 right-4 h-2 w-2 rounded-full bg-success" />
                      </motion.div>
                    );
                  },
                )}

                {/* EMPTY SLOTS */}

                {Array.from(
                  { length: remainingSpots },
                  (_, index) => (
                    <motion.div
                      layout={!reduceMotion}
                      key={`empty-${index}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="flex min-h-[132px] flex-col justify-between rounded-2xl border border-dashed border-border bg-bg/20 p-4"
                    >

                      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-dashed border-border text-text-subtle">

                        <svg
                          viewBox="0 0 24 24"
                          className="h-5 w-5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <circle cx="12" cy="8" r="3" />

                          <path d="M5 20C5 16.7 8 14 12 14S19 16.7 19 20" />

                          <path d="M19 3V9M16 6H22" />
                        </svg>
                      </div>

                      <div>
                        <p className="text-xs font-medium text-text-muted">
                          Room for one more
                        </p>

                        <p className="mt-1 text-[10px] text-text-subtle">
                          Empty slot
                        </p>
                      </div>
                    </motion.div>
                  ),
                )}
              </AnimatePresence>
            </div>

            {/* ROSTER FOOTER */}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-3">

              <p
                aria-live="polite"
                className="text-xs text-text-muted"
              >
                {remainingSpots === 0
                  ? "The whole group is in."
                  : `Waiting on ${remainingSpots} more ${
                      remainingSpots === 1
                        ? "person"
                        : "people"
                    }.`}
              </p>

              <span className="flex items-center gap-1.5 text-[11px] text-success">
                <span className="h-1.5 w-1.5 rounded-full bg-success" />
                Live updates
              </span>
            </div>
          </motion.section>

          {/* RIGHT SIDE */}

          <motion.aside
            initial={hidden}
            animate={entrance}
            transition={{
              duration: 0.4,
              delay: reduceMotion ? 0 : 0.15,
            }}
            className="space-y-4"
          >

            {/* INVITATION */}

            <div className="relative overflow-hidden rounded-3xl border border-border bg-surface p-5 sm:p-6">

              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full border border-primary/15"
              />

              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-7 -top-7 h-24 w-24 rounded-full border border-primary/15"
              />

              <div className="relative">

                <div className="flex items-start gap-3">

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary-light">

                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="18" cy="5" r="3" />
                      <circle cx="6" cy="12" r="3" />
                      <circle cx="18" cy="19" r="3" />

                      <path d="M8.7 10.7L15.3 6.3M8.7 13.3L15.3 17.7" />
                    </svg>
                  </div>

                  <div>
                    <h2 className="font-heading text-lg font-bold">
                      Bring your people.
                    </h2>

                    <p className="mt-1 text-xs leading-relaxed text-text-muted">
                      Good decisions require bad influences.
                      Send them the link.
                    </p>
                  </div>
                </div>

                {/* ROOM CODE */}

                <div className="mt-5 rounded-2xl border border-border bg-bg p-4">

                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-text-subtle">
                    Room code
                  </p>

                  <p className="mt-2 break-all font-mono text-2xl font-bold tracking-[0.12em] text-primary-light sm:text-3xl">
                    {room.room_code}
                  </p>

                  <p className="mt-3 break-all text-[11px] leading-relaxed text-text-subtle">
                    {inviteLink}
                  </p>
                </div>

                {/* COPY BUTTON */}

                <motion.button
                  type="button"
                  whileHover={
                    reduceMotion ? {} : { y: -2 }
                  }
                  whileTap={
                    reduceMotion ? {} : { scale: 0.98 }
                  }
                  onClick={copyInviteLink}
                  className={`mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
                    copied
                      ? "bg-success/15 text-success"
                      : "border border-border bg-surface-hover text-text hover:border-primary/50"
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
                    >
                      <rect
                        x="8"
                        y="8"
                        width="12"
                        height="12"
                        rx="2"
                      />

                      <path d="M16 8V5A2 2 0 0 0 14 3H5A2 2 0 0 0 3 5V14A2 2 0 0 0 5 16H8" />
                    </svg>
                  )}

                  {copied
                    ? "Link copied!"
                    : "Copy invitation link"}
                </motion.button>

                <p
                  aria-live="polite"
                  className="sr-only"
                >
                  {copied ? "Invitation link copied." : ""}
                </p>
              </div>
            </div>

            {/* GAME CONTROLS */}

            <div className="overflow-hidden rounded-3xl border border-border bg-surface p-5 sm:p-6">

              <div className="flex items-center gap-3">

                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">

                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 3L14.5 9.5L21 12L14.5 14.5L12 21L9.5 14.5L3 12L9.5 9.5L12 3Z" />
                  </svg>
                </div>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-text-subtle">
                    What happens next
                  </p>

                  <h3 className="mt-1 font-heading text-lg font-bold">
                    {isCurrentAdmin
                      ? "You're in charge."
                      : "The host has the wheel."}
                  </h3>
                </div>
              </div>

              {isCurrentAdmin ? (
                <>
                  <p className="mt-4 text-xs leading-relaxed text-text-muted">
                    Once your people are here, kick things off
                    and choose what the group plays.
                  </p>

                  <motion.button
                    type="button"
                    whileHover={
                      canStart && !reduceMotion
                        ? { y: -2 }
                        : {}
                    }
                    whileTap={
                      canStart && !reduceMotion
                        ? { scale: 0.98 }
                        : {}
                    }
                    onClick={handleStartGame}
                    disabled={!canStart}
                    className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-bold text-bg transition disabled:cursor-not-allowed disabled:opacity-40 enabled:hover:brightness-95"
                  >
                    {starting ? (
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

                        Getting started...
                      </>
                    ) : (
                      <>
                        Choose game

                        <svg
                          viewBox="0 0 24 24"
                          className="h-4 w-4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M5 12H19M12 5L19 12L12 19" />
                        </svg>
                      </>
                    )}
                  </motion.button>

                  <p className="mt-2 text-center text-[11px] text-text-subtle">
                    {participantCount < 2
                      ? "At least 2 players are needed."
                      : `${participantCount} people are ready to play.`}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-4 text-xs leading-relaxed text-text-muted">
                    The host decides when the chaos begins.
                    Meanwhile, feel free to bring more people in.
                  </p>

                  <div className="mt-5 flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">

                    <div className="flex items-center gap-1">

                      {[0, 1, 2].map((dot) => (
                        <motion.span
                          key={dot}
                          animate={
                            reduceMotion
                              ? { opacity: 1 }
                              : {
                                  opacity: [
                                    0.3, 1, 0.3,
                                  ],
                                }
                          }
                          transition={{
                            duration: 1.2,
                            repeat: Infinity,
                            delay: dot * 0.2,
                          }}
                          className="h-1.5 w-1.5 rounded-full bg-primary-light"
                        />
                      ))}
                    </div>

                    <span className="text-xs font-medium text-primary-light">
                      Waiting for the host
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* ROOM SUMMARY */}

            <div className="rounded-2xl border border-border bg-surface/60 p-4">

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-text-muted">
                  Room status
                </span>

                <span className="flex items-center gap-1.5 text-xs font-semibold text-success">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" />
                  Active
                </span>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="text-xs text-text-muted">
                  Your role
                </span>

                <span className="text-xs font-semibold">
                  {isCurrentAdmin ? "Host" : "Player"}
                </span>
              </div>
            </div>

            {/* ERRORS */}

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  role="alert"
                  className="rounded-xl border border-error/20 bg-error/10 p-4 text-xs leading-relaxed text-error"
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.aside>
        </div>
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}

export default Lobby;