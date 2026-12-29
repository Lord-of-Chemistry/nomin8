import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { supabase, ensureAuthenticated } from "../lib/supabase";
import Header from "../components/Header";
import Footer from "../components/Footer";

type Room = {
  id: string;
  group_name: string;
  status: string;
  selected_game_mode: string | null;
};

const GAME_MODES = [
  {
    id: "nomin8",
    name: "NOMIN8",
    category: "The original",
    description:
      "Find out what your friends really think. Who's most likely to do absolutely anything?",
    players: "2–20 players",
    accent: "purple",
  },
  {
    id: "impostor",
    name: "THE IMPOSTOR",
    category: "A game of deception",
    description:
      "One person doesn't know the secret word. Give clues, find the outsider, and keep your cover.",
    players: "3–20 players",
    accent: "lime",
  },
];

function Nomin8Artwork() {
  return (
    <svg
      viewBox="0 0 300 230"
      fill="none"
      className="h-full w-full"
      aria-hidden="true"
    >
      <circle cx="150" cy="115" r="91" fill="#8B5CF6" opacity=".08" />
      <circle
        cx="150"
        cy="115"
        r="73"
        stroke="#A78BFA"
        strokeWidth="1.5"
        strokeDasharray="5 7"
        opacity=".45"
      />

      <rect
        x="84"
        y="64"
        width="132"
        height="104"
        rx="22"
        fill="#8B5CF6"
        fillOpacity=".16"
        stroke="#A78BFA"
        strokeOpacity=".7"
        strokeWidth="1.5"
      />

      <path
        d="M112 111C112 94 128 81 150 81C172 81 188 94 188 111C188 128 172 141 150 141C128 141 112 128 112 111Z"
        stroke="#C4B5FD"
        strokeWidth="3"
      />
      <circle cx="133" cy="109" r="7" fill="#D7FF65" />
      <circle cx="167" cy="109" r="7" fill="#D7FF65" />
      <path
        d="M137 125C145 133 155 133 163 125"
        stroke="#C4B5FD"
        strokeWidth="3"
        strokeLinecap="round"
      />

      <path
        d="M58 54L63 67L76 72L63 77L58 90L53 77L40 72L53 67L58 54Z"
        fill="#D7FF65"
      />
      <path
        d="M235 136L239 147L250 151L239 155L235 166L231 155L220 151L231 147L235 136Z"
        fill="#A78BFA"
      />
      <circle cx="226" cy="61" r="5" fill="#D7FF65" />
      <circle cx="70" cy="166" r="4" fill="#A78BFA" />
      <circle cx="203" cy="183" r="3" fill="#C4B5FD" />
    </svg>
  );
}

function ImpostorArtwork() {
  return (
    <svg
      viewBox="0 0 300 230"
      fill="none"
      className="h-full w-full"
      aria-hidden="true"
    >
      <circle cx="150" cy="115" r="91" fill="#D7FF65" opacity=".06" />
      <circle
        cx="150"
        cy="115"
        r="73"
        stroke="#D7FF65"
        strokeWidth="1.5"
        strokeDasharray="5 7"
        opacity=".35"
      />

      <path
        d="M150 48L207 70V116C207 151 182 176 150 190C118 176 93 151 93 116V70L150 48Z"
        fill="#D7FF65"
        fillOpacity=".1"
        stroke="#D7FF65"
        strokeOpacity=".75"
        strokeWidth="2"
      />

      <path
        d="M150 75C128 75 111 93 111 115C111 137 128 154 150 154C172 154 189 137 189 115C189 93 172 75 150 75Z"
        fill="#D7FF65"
        fillOpacity=".12"
        stroke="#D7FF65"
        strokeWidth="2"
      />

      <path
        d="M128 108L143 101L150 108L157 101L172 108"
        stroke="#D7FF65"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M135 129C143 135 157 135 165 129"
        stroke="#D7FF65"
        strokeWidth="3"
        strokeLinecap="round"
      />

      <path
        d="M57 71L62 84L75 89L62 94L57 107L52 94L39 89L52 84L57 71Z"
        fill="#D7FF65"
        opacity=".8"
      />
      <circle cx="229" cy="71" r="5" fill="#D7FF65" />
      <circle cx="75" cy="160" r="4" fill="#D7FF65" opacity=".6" />
      <path
        d="M225 148L229 158L239 162L229 166L225 176L221 166L211 162L221 158L225 148Z"
        fill="#D7FF65"
        opacity=".7"
      />
    </svg>
  );
}

function GameModeSelection() {
  const { roomId } = useParams();
  const navigate = useNavigate();

  const [room, setRoom] = useState<Room | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState(false);
  const [error, setError] = useState("");

  const loadRoom = useCallback(async () => {
    if (!roomId) {
      setError("Invalid room.");
      setLoading(false);
      return;
    }

    try {
      const user = await ensureAuthenticated();
      if (!user) throw new Error("Authentication required.");

      const { data: roomData, error: roomError } = await supabase
        .from("rooms")
        .select("id, group_name, status, selected_game_mode")
        .eq("id", roomId)
        .single();

      if (roomError) throw roomError;

      const { data: participantData, error: participantError } = await supabase
        .from("participants")
        .select("user_id, role")
        .eq("room_id", roomId)
        .eq("user_id", user.id)
        .single();

      if (participantError) throw participantError;

      setRoom(roomData);
      setIsAdmin(participantData.role === "admin");

      if (roomData.status !== "playing") {
        navigate(`/room/${roomId}/lobby`, { replace: true });
        return;
      }

      if (roomData.selected_game_mode) {
        navigate(
          roomData.selected_game_mode === "impostor"
            ? `/room/${roomId}/impostor`
            : `/room/${roomId}/game`,
          { replace: true },
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load game selection.",
      );
    } finally {
      setLoading(false);
    }
  }, [roomId, navigate]);

  useEffect(() => {
    loadRoom();

    if (!roomId) return;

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
        (payload) => {
          const updatedRoom = payload.new as Room;

          if (updatedRoom.selected_game_mode) {
            navigate(
              updatedRoom.selected_game_mode === "impostor"
                ? `/room/${roomId}/impostor`
                : `/room/${roomId}/game`,
              { replace: true },
            );
          }

          if (updatedRoom.status !== "playing") {
            navigate(`/room/${roomId}/lobby`, { replace: true });
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId, loadRoom, navigate]);

  async function handleSelectMode(mode: string) {
    if (!room || !isAdmin || selecting) return;

    setSelecting(true);
    setError("");

    try {
      const { error: selectError } = await supabase.rpc("select_game_mode", {
        p_room_id: room.id,
        p_game_mode: mode,
      });

      if (selectError) throw selectError;

      navigate(
        mode === "impostor"
          ? `/room/${room.id}/impostor`
          : `/room/${room.id}/game`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not select game mode.",
      );
      setSelecting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-text-muted">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
          <p className="text-sm">Loading game selection...</p>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header />
        <main className="flex flex-1 flex-col items-center justify-center px-5 text-center">
          <h1 className="font-heading text-3xl font-bold text-text">
            Room unavailable.
          </h1>
          <p className="mt-3 text-sm text-text-muted">
            {error || "We couldn't find this room."}
          </p>
          <button
            onClick={() => navigate("/")}
            className="mt-7 rounded-full bg-primary px-7 py-3 font-semibold text-white transition hover:opacity-90"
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
      <div className="pointer-events-none absolute -left-40 top-20 h-96 w-96 rounded-full bg-primary/15 blur-[130px]" />
      <div className="pointer-events-none absolute -right-40 bottom-10 h-96 w-96 rounded-full bg-accent/10 blur-[130px]" />

      <Header />

      <main className="relative z-10 mx-auto flex w-full flex-1 flex-col justify-center px-5 py-14 sm:px-8 lg:px-14">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-12 flex flex-col items-center text-center"
        >
          <div className="inline-flex items-center gap-3 rounded-full border border-border bg-surface/70 px-4 py-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
            </span>
            <span className="truncate text-xs font-semibold uppercase tracking-[0.16em] text-text-muted">
              {room.group_name}
            </span>
          </div>

          <p className="mt-8 text-xs font-bold uppercase tracking-[0.24em] text-primary-light">
            GAME SELECTION
          </p>

          <h1 className="mt-4 font-heading text-4xl font-black tracking-tight sm:text-6xl lg:text-7xl">
            What are we <span className="text-primary-light">playing?</span>
          </h1>

          <p className="mt-5 text-sm leading-relaxed text-text-muted sm:text-base">
            Two games. Two very different experiences. Pick your game.
          </p>

          <div className="mt-6 rounded-full border border-border bg-surface/50 px-4 py-2 text-xs font-medium text-text-subtle">
            {isAdmin
              ? "You're the host. Choose the game for everyone."
              : "Waiting for the host to make a choice."}
          </div>
        </motion.div>

        <div className="grid gap-6 lg:grid-cols-2">
          {GAME_MODES.map((mode, index) => {
            const isNomin8 = mode.id === "nomin8";

            return (
              <motion.button
                key={mode.id}
                type="button"
                disabled={!isAdmin || selecting}
                onClick={() => handleSelectMode(mode.id)}
                initial={{ opacity: 0, y: 28 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.12 + index * 0.12 }}
                whileHover={
                  isAdmin && !selecting
                    ? { y: -6, transition: { duration: 0.2 } }
                    : undefined
                }
                whileTap={isAdmin && !selecting ? { scale: 0.99 } : undefined}
                className={`group relative flex min-h-[410px] flex-col overflow-hidden rounded-[30px] border p-7 text-left transition-colors duration-300 sm:min-h-[460px] sm:p-10 ${
                  isNomin8
                    ? "border-primary/25 bg-gradient-to-br from-primary/15 via-surface to-surface hover:border-primary/60"
                    : "border-accent/20 bg-gradient-to-br from-accent/10 via-surface to-surface hover:border-accent/50"
                } ${
                  !isAdmin || selecting ? "cursor-default" : "cursor-pointer"
                }`}
              >
                <div
                  className={`pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full blur-[80px] transition-opacity duration-500 ${
                    isNomin8
                      ? "bg-primary/15 group-hover:bg-primary/25"
                      : "bg-accent/10 group-hover:bg-accent/20"
                  }`}
                />

                <div className="relative z-10 flex items-start justify-between gap-4">
                  <div>
                    <span
                      className={`text-xs font-bold uppercase tracking-[0.2em] ${
                        isNomin8 ? "text-primary-light" : "text-accent"
                      }`}
                    >
                      0{index + 1} / {mode.category}
                    </span>

                    <h2 className="mt-4 font-heading text-3xl font-black tracking-tight sm:text-4xl">
                      {mode.name}
                    </h2>
                  </div>

                  <span
                    className={`rounded-full border px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider ${
                      isNomin8
                        ? "border-primary/30 bg-primary/10 text-primary-light"
                        : "border-accent/30 bg-accent/10 text-accent"
                    }`}
                  >
                    {isNomin8 ? "VOTING" : "BLUFFING"}
                  </span>
                </div>

                <div className="relative z-10 mx-auto my-2 h-[190px] w-full transition-transform duration-500 group-hover:scale-105 sm:h-[210px]">
                  {isNomin8 ? <Nomin8Artwork /> : <ImpostorArtwork />}
                </div>

                <div className="relative z-10 mt-auto">
                  <p className="text-sm leading-relaxed text-text-muted sm:text-base">
                    {mode.description}
                  </p>

                  <div className="mt-7 flex items-center justify-between border-t border-border/70 pt-5">
                    <span className="text-xs font-semibold text-text-subtle">
                      {mode.players}
                    </span>

                    <span
                      className={`flex items-center gap-2 text-sm font-bold transition-transform duration-200 group-hover:translate-x-1 ${
                        isNomin8 ? "text-primary-light" : "text-accent"
                      }`}
                    >
                      {isAdmin ? "Select game" : "Host selects"}
                      <svg
                        viewBox="0 0 20 20"
                        fill="none"
                        className="h-4 w-4"
                        aria-hidden="true"
                      >
                        <path
                          d="M4 10H16M10 4L16 10L10 16"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>

        <AnimatePresence>
          {selecting && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-8 flex items-center justify-center gap-3 text-sm text-primary-light"
            >
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
              Setting up the game...
            </motion.div>
          )}

          {error && (
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="mx-auto mt-8 w-full rounded-xl border border-error/20 bg-error/10 p-4 text-center text-sm text-error"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>
      </main>

      <Footer />
    </div>
  );
}

export default GameModeSelection;
