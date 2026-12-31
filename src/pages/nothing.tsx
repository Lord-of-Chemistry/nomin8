import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  useNavigate,
  useParams,
} from "react-router-dom";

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

type GameMode = "nomin8" | "impostor";

type Room = {
  id: string;
  group_name: string;
  status: string;
  selected_game_mode: string | null;
};

const GAME_MODES = [
  {
    id: "nomin8" as const,
    name: "Nomin8.",
    category: "THE ORIGINAL",
    label: "VOTING",
    description:
      "Who in the group is most likely to do absolutely anything? Time to expose your friends.",
    players: "2–20 players",
    minimum: 2,
    number: "01",
  },
  {
    id: "impostor" as const,
    name: "The Impostor.",
    category: "TRUST NO ONE",
    label: "BLUFFING",
    description:
      "One person doesn't know the secret word. Everyone else is trying to figure out who.",
    players: "3–20 players",
    minimum: 3,
    number: "02",
  },
];

function Arrow() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M5 12H19M12 5L19 12L12 19" />
    </svg>
  );
}

function Nomin8Artwork() {
  const reduceMotion = useReducedMotion();

  return (
    <svg
      viewBox="0 0 320 180"
      fill="none"
      className="h-full w-full"
      aria-hidden="true"
    >
      <circle
        cx="160"
        cy="90"
        r="70"
        fill="#8B5CF6"
        fillOpacity=".07"
      />

      <motion.g
        animate={
          reduceMotion
            ? {}
            : { rotate: 360 }
        }
        transition={{
          duration: 35,
          repeat: Infinity,
          ease: "linear",
        }}
        style={{ transformOrigin: "160px 90px" }}
      >
        <circle
          cx="160"
          cy="90"
          r="68"
          stroke="#A78BFA"
          strokeOpacity=".35"
          strokeDasharray="4 7"
        />

        <circle
          cx="160"
          cy="22"
          r="3"
          fill="#D7FF65"
        />
      </motion.g>

      {/* BACK CARDS */}

      <motion.g
        animate={
          reduceMotion
            ? {}
            : {
                y: [0, -5, 0],
                rotate: [-9, -11, -9],
              }
        }
        transition={{
          duration: 5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        style={{ transformOrigin: "135px 90px" }}
      >
        <rect
          x="75"
          y="48"
          width="116"
          height="84"
          rx="15"
          transform="rotate(-10 75 48)"
          fill="#211735"
          stroke="#A78BFA"
          strokeOpacity=".5"
        />

        <circle
          cx="111"
          cy="81"
          r="13"
          fill="#F472B6"
          fillOpacity=".7"
        />

        <path
          d="M95 115C99 102 123 102 127 115"
          stroke="#F472B6"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </motion.g>

      <motion.g
        animate={
          reduceMotion
            ? {}
            : {
                y: [0, 5, 0],
              }
        }
        transition={{
          duration: 4,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      >
        <rect
          x="174"
          y="47"
          width="72"
          height="91"
          rx="15"
          transform="rotate(12 174 47)"
          fill="#1D1930"
          stroke="#A78BFA"
          strokeOpacity=".55"
        />

        <circle
          cx="204"
          cy="79"
          r="13"
          fill="#60A5FA"
          fillOpacity=".7"
        />

        <path
          d="M187 114C191 101 215 101 219 114"
          stroke="#60A5FA"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </motion.g>

      {/* MAIN VOTE CARD */}

      <motion.g
        animate={
          reduceMotion
            ? {}
            : { y: [0, -4, 0] }
        }
        transition={{
          duration: 3.5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      >
        <rect
          x="109"
          y="48"
          width="102"
          height="89"
          rx="18"
          fill="#302052"
          stroke="#A78BFA"
          strokeWidth="1.5"
        />

        <rect
          x="124"
          y="64"
          width="72"
          height="7"
          rx="3.5"
          fill="#A78BFA"
          fillOpacity=".5"
        />

        <rect
          x="135"
          y="77"
          width="50"
          height="5"
          rx="2.5"
          fill="#A78BFA"
          fillOpacity=".25"
        />

        <rect
          x="124"
          y="95"
          width="72"
          height="28"
          rx="9"
          fill="#D7FF65"
        />

        <path
          d="M151 109L157 115L169 103"
          stroke="#181321"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </motion.g>

      <path
        d="M65 20L69 32L81 36L69 40L65 52L61 40L49 36L61 32L65 20Z"
        fill="#D7FF65"
      />

      <path
        d="M256 118L260 128L270 132L260 136L256 146L252 136L242 132L252 128L256 118Z"
        fill="#A78BFA"
      />

      <circle
        cx="251"
        cy="28"
        r="4"
        fill="#F472B6"
      />

      <circle
        cx="77"
        cy="145"
        r="3"
        fill="#A78BFA"
      />
    </svg>
  );
}

function ImpostorArtwork() {
  const reduceMotion = useReducedMotion();

  return (
    <svg
      viewBox="0 0 320 180"
      fill="none"
      className="h-full w-full"
      aria-hidden="true"
    >
      <circle
        cx="160"
        cy="90"
        r="70"
        fill="#D7FF65"
        fillOpacity=".04"
      />

      <motion.g
        animate={
          reduceMotion
            ? {}
            : { rotate: -360 }
        }
        transition={{
          duration: 35,
          repeat: Infinity,
          ease: "linear",
        }}
        style={{ transformOrigin: "160px 90px" }}
      >
        <circle
          cx="160"
          cy="90"
          r="68"
          stroke="#D7FF65"
          strokeOpacity=".3"
          strokeDasharray="4 7"
        />

        <circle
          cx="160"
          cy="22"
          r="3"
          fill="#D7FF65"
        />
      </motion.g>

      {/* KNOWN WORD */}

      <motion.g
        animate={
          reduceMotion
            ? {}
            : {
                y: [0, -5, 0],
                rotate: [-8, -10, -8],
              }
        }
        transition={{
          duration: 4,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        style={{ transformOrigin: "105px 90px" }}
      >
        <rect
          x="73"
          y="47"
          width="72"
          height="91"
          rx="14"
          transform="rotate(-10 73 47)"
          fill="#252A20"
          stroke="#D7FF65"
          strokeOpacity=".5"
        />

        <path
          d="M89 89L102 102L127 76"
          stroke="#D7FF65"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </motion.g>

      {/* UNKNOWN WORD */}

      <motion.g
        animate={
          reduceMotion
            ? {}
            : {
                y: [0, 5, 0],
                rotate: [8, 10, 8],
              }
        }
        transition={{
          duration: 4.5,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        style={{ transformOrigin: "215px 90px" }}
      >
        <rect
          x="185"
          y="47"
          width="72"
          height="91"
          rx="14"
          transform="rotate(10 185 47)"
          fill="#2A2133"
          stroke="#F472B6"
          strokeOpacity=".6"
        />

        <path
          d="M211 78C211 70 217 65 225 65C233 65 239 70 239 77C239 88 225 89 225 98"
          stroke="#F472B6"
          strokeWidth="3"
          strokeLinecap="round"
        />

        <circle
          cx="225"
          cy="110"
          r="2.5"
          fill="#F472B6"
        />
      </motion.g>

      {/* CENTRAL MASK */}

      <motion.g
        animate={
          reduceMotion
            ? {}
            : { y: [0, -4, 0] }
        }
        transition={{
          duration: 3,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      >
        <path
          d="M160 43L195 57V88C195 112 179 129 160 139C141 129 125 112 125 88V57L160 43Z"
          fill="#25291E"
          stroke="#D7FF65"
          strokeWidth="1.5"
        />

        <path
          d="M137 81L151 75L160 83L169 75L183 81"
          stroke="#D7FF65"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <path
          d="M146 103C154 109 166 109 174 103"
          stroke="#D7FF65"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </motion.g>

      <path
        d="M63 20L67 32L79 36L67 40L63 52L59 40L47 36L59 32L63 20Z"
        fill="#D7FF65"
        fillOpacity=".8"
      />

      <path
        d="M259 121L263 131L273 135L263 139L259 149L255 139L245 135L255 131L259 121Z"
        fill="#D7FF65"
        fillOpacity=".7"
      />

      <circle
        cx="250"
        cy="27"
        r="4"
        fill="#F472B6"
      />

      <circle
        cx="76"
        cy="145"
        r="3"
        fill="#D7FF65"
        fillOpacity=".6"
      />
    </svg>
  );
}

function GameModeSelection() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();

  const [room, setRoom] = useState<Room | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [playerCount, setPlayerCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] =
    useState<GameMode | null>(null);
  const [error, setError] = useState("");

  const requestId = useRef(0);
  const selectionLock = useRef(false);

  const routeToGame = useCallback(
    (mode: string) => {
      if (!roomId) return;

      if (mode === "nomin8") {
        navigate(`/room/${roomId}/game`, {
          replace: true,
        });
      } else if (mode === "impostor") {
        navigate(`/room/${roomId}/impostor`, {
          replace: true,
        });
      }
    },
    [navigate, roomId],
  );

  const loadRoom = useCallback(
    async (isActive: () => boolean) => {
      const request = ++requestId.current;

      if (!roomId) {
        if (isActive()) {
          setError("Invalid room.");
          setLoading(false);
        }

        return;
      }

      try {
        const user = await ensureAuthenticated();

        if (!user) {
          throw new Error(
            "Authentication required.",
          );
        }

        const {
          data: roomData,
          error: roomError,
        } = await supabase
          .from("rooms")
          .select(
            "id, group_name, status, selected_game_mode",
          )
          .eq("id", roomId)
          .single();

        if (roomError) throw roomError;

        const {
          data: participantData,
          error: participantError,
        } = await supabase
          .from("participants")
          .select("user_id, role")
          .eq("room_id", roomId);

        if (participantError) {
          throw participantError;
        }

        if (
          !isActive() ||
          request !== requestId.current
        ) {
          return;
        }

        const currentParticipant =
          participantData?.find(
            (participant) =>
              participant.user_id === user.id,
          );

        if (!currentParticipant) {
          throw new Error(
            "You're not a participant in this room.",
          );
        }

        setRoom(roomData);
        setPlayerCount(
          participantData?.length ?? 0,
        );

        setIsAdmin(
          currentParticipant.role === "admin",
        );

        setError("");

        if (roomData.status !== "playing") {
          navigate(`/room/${roomId}/lobby`, {
            replace: true,
          });

          return;
        }

        if (roomData.selected_game_mode) {
          routeToGame(
            roomData.selected_game_mode,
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
            : "Could not load game selection.",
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
    [roomId, navigate, routeToGame],
  );

  useEffect(() => {
    let active = true;

    const isActive = () => active;

    void loadRoom(isActive);

    if (!roomId) {
      return () => {
        active = false;
      };
    }

    const channel = supabase
      .channel(`game-selection-${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "rooms",
          filter: `id=eq.${roomId}`,
        },
        () => {
          void loadRoom(isActive);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "participants",
          filter: `room_id=eq.${roomId}`,
        },
        () => {
          void loadRoom(isActive);
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void loadRoom(isActive);
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [roomId, loadRoom]);

  async function handleSelectMode(
    mode: GameMode,
  ) {
    if (
      !room ||
      !isAdmin ||
      selectionLock.current ||
      room.status !== "playing"
    ) {
      return;
    }

    const selectedMode = GAME_MODES.find(
      (game) => game.id === mode,
    );

    if (
      !selectedMode ||
      playerCount < selectedMode.minimum
    ) {
      return;
    }

    selectionLock.current = true;
    setSelecting(mode);
    setError("");

    try {
      const { error: selectError } =
        await supabase.rpc("select_game_mode", {
          p_room_id: room.id,
          p_game_mode: mode,
        });

      if (selectError) throw selectError;

      routeToGame(mode);
    } catch (err) {
      selectionLock.current = false;
      setSelecting(null);

      setError(
        err instanceof Error
          ? err.message
          : "Could not select the game.",
      );
    }
  }

  const entrance = reduceMotion
    ? { opacity: 1 }
    : { opacity: 1, y: 0 };

  const hidden = reduceMotion
    ? { opacity: 0 }
    : { opacity: 0, y: 14 };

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
            Getting the games together...
          </p>
        </main>

        <Footer />
      </div>
    );
  }

  // UNAVAILABLE

  if (!room) {
    return (
      <div className="flex min-h-screen flex-col bg-bg text-text">
        <Header />

        <main className="flex flex-1 flex-col items-center justify-center px-5 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-error/20 bg-error/10 text-error">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              className="h-8 w-8"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M9 9L15 15M15 9L9 15" />
            </svg>
          </div>

          <h1 className="mt-5 font-heading text-3xl font-bold">
            Room unavailable.
          </h1>

          <p className="mt-2 text-sm text-text-muted">
            {error || "We couldn't find this room."}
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

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg text-text">

      {/* BACKGROUND */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -left-32 top-20 h-80 w-80 rounded-full bg-primary/10 blur-[110px]" />

        <div className="absolute -right-32 bottom-0 h-80 w-80 rounded-full bg-accent/5 blur-[110px]" />
      </div>

      <Header />

      <main className="relative z-10 mx-auto flex w-full flex-1 flex-col justify-center px-5 py-8 sm:px-8 lg:px-12 xl:px-16">

        {/* HEADING */}

        <motion.div
          initial={hidden}
          animate={entrance}
          transition={{ duration: 0.4 }}
          className="mb-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">

            <div className="flex min-w-0 items-center gap-2 rounded-full border border-border bg-surface/70 px-3 py-1.5">

              <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />

              <span className="truncate text-[11px] font-semibold text-text-muted">
                {room.group_name}
              </span>
            </div>

            <span className="font-mono text-xs text-text-subtle">
              01 / GAME SELECTION
            </span>
          </div>

          <div className="mt-7 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">

            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary-light">
                The group decides. The host clicks.
              </p>

              <h1 className="mt-3 font-heading text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
                What's the
                <span className="text-primary-light">
                  {" "}chaos?
                </span>
              </h1>

              <p className="mt-2 text-sm leading-relaxed text-text-muted">
                Two games. Very different reasons to lose
                trust in your friends.
              </p>
            </div>

            {/* ROLE STATUS */}

            <div className="flex w-fit items-center gap-3 rounded-xl border border-border bg-surface/70 px-4 py-3">

              <div className="relative flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary-light">

                {isAdmin ? (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-5 w-5"
                  >
                    <path d="M3 6L7 10L12 4L17 10L21 6L19 19H5L3 6Z" />
                    <path d="M5 19H19" />
                  </svg>
                ) : (
                  <div className="flex items-center gap-1">
                    {[0, 1, 2].map((dot) => (
                      <motion.span
                        key={dot}
                        animate={
                          reduceMotion
                            ? {}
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
                )}
              </div>

              <div>
                <p className="text-xs font-semibold">
                  {isAdmin
                    ? "Your call."
                    : "Host is deciding."}
                </p>

                <p className="mt-1 text-[11px] text-text-subtle">
                  {isAdmin
                    ? "Choose for everyone."
                    : "Everyone moves together."}
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* GAME CARDS */}

        <div className="grid items-stretch gap-4 md:grid-cols-2 lg:gap-5">

          {GAME_MODES.map((mode, index) => {
            const isNomin8 =
              mode.id === "nomin8";

            const enoughPlayers =
              playerCount >= mode.minimum;

            const canSelect =
              isAdmin &&
              !selecting &&
              enoughPlayers;

            const isSelecting =
              selecting === mode.id;

            return (
              <motion.button
                key={mode.id}
                type="button"
                disabled={!canSelect}
                onClick={() =>
                  handleSelectMode(mode.id)
                }
                initial={hidden}
                animate={entrance}
                transition={{
                  duration: 0.4,
                  delay: reduceMotion
                    ? 0
                    : 0.1 + index * 0.1,
                }}
                whileHover={
                  canSelect && !reduceMotion
                    ? { y: -4 }
                    : {}
                }
                whileTap={
                  canSelect && !reduceMotion
                    ? { scale: 0.99 }
                    : {}
                }
                className={`group relative flex w-full flex-col overflow-hidden rounded-3xl border p-5 text-left transition-colors duration-300 sm:p-6 ${
                  isNomin8
                    ? "border-primary/30 bg-gradient-to-br from-primary/15 via-surface to-surface enabled:hover:border-primary/70"
                    : "border-accent/25 bg-gradient-to-br from-accent/10 via-surface to-surface enabled:hover:border-accent/60"
                } ${
                  canSelect
                    ? "cursor-pointer"
                    : "cursor-default"
                } focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  isNomin8
                    ? "focus-visible:outline-primary-light"
                    : "focus-visible:outline-accent"
                }`}
              >

                {/* CARD GLOW */}

                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full blur-[70px] transition-opacity duration-500 ${
                    isNomin8
                      ? "bg-primary/20"
                      : "bg-accent/15"
                  }`}
                />

                {/* CARD HEADER */}

                <div className="relative z-10 flex items-start justify-between gap-3">

                  <div>
                    <p
                      className={`text-[10px] font-bold uppercase tracking-[0.18em] ${
                        isNomin8
                          ? "text-primary-light"
                          : "text-accent"
                      }`}
                    >
                      {mode.number} / {mode.category}
                    </p>

                    <h2 className="mt-2 font-heading text-2xl font-bold tracking-tight sm:text-3xl">
                      {mode.name}
                    </h2>
                  </div>

                  <span
                    className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold tracking-wide ${
                      isNomin8
                        ? "border-primary/30 bg-primary/10 text-primary-light"
                        : "border-accent/30 bg-accent/10 text-accent"
                    }`}
                  >
                    {mode.label}
                  </span>
                </div>

                {/* ARTWORK */}

                <div className="relative z-10 my-2 h-32 w-full transition-transform duration-500 group-enabled:group-hover:scale-105 sm:h-40">
                  {isNomin8 ? (
                    <Nomin8Artwork />
                  ) : (
                    <ImpostorArtwork />
                  )}
                </div>

                {/* DESCRIPTION */}

                <p className="relative z-10 text-sm leading-relaxed text-text-muted">
                  {mode.description}
                </p>

                {/* FOOTER */}

                <div className="relative z-10 mt-5 flex items-center justify-between gap-3 border-t border-border/70 pt-4">

                  <div className="flex items-center gap-1.5 text-xs text-text-subtle">

                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4"
                    >
                      <circle cx="9" cy="8" r="3" />
                      <path d="M3 20V18A6 6 0 0 1 15 18V20" />
                      <path d="M16 5A3 3 0 0 1 16 11M18 14A5 5 0 0 1 21 19" />
                    </svg>

                    {mode.players}
                  </div>

                  <span
                    className={`flex items-center gap-2 text-xs font-bold transition-transform duration-200 ${
                      canSelect
                        ? "group-hover:translate-x-1"
                        : ""
                    } ${
                      !enoughPlayers
                        ? "text-text-subtle"
                        : isNomin8
                          ? "text-primary-light"
                          : "text-accent"
                    }`}
                  >
                    {isSelecting ? (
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
                          className="h-4 w-4 rounded-full border-2 border-current/30 border-t-current"
                        />

                        Setting up...
                      </>
                    ) : !enoughPlayers ? (
                      `Needs ${mode.minimum}+ players`
                    ) : isAdmin ? (
                      <>
                        Play this
                        <Arrow />
                      </>
                    ) : (
                      "Host selects"
                    )}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* BOTTOM STATUS */}

        <motion.div
          initial={hidden}
          animate={entrance}
          transition={{
            duration: 0.4,
            delay: reduceMotion ? 0 : 0.3,
          }}
          className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface/50 px-4 py-3"
        >

          <div className="flex items-center gap-2">

            <span className="relative flex h-2 w-2">

              {!reduceMotion && !isAdmin && (
                <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-40" />
              )}

              <span className="relative h-2 w-2 rounded-full bg-accent" />
            </span>

            <p
              aria-live="polite"
              className="text-xs text-text-muted"
            >
              {selecting
                ? "Getting everyone's game ready..."
                : isAdmin
                  ? "Pick a game to get things moving."
                  : "Waiting for the host's choice..."}
            </p>
          </div>

          <span className="text-[11px] text-text-subtle">
            {playerCount}{" "}
            {playerCount === 1
              ? "person"
              : "people"}{" "}
            in this room
          </span>
        </motion.div>

        {/* ERROR */}

        <AnimatePresence>
          {error && (
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              role="alert"
              className="mt-4 rounded-xl border border-error/20 bg-error/10 p-4 text-sm text-error"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}

export default GameModeSelection;