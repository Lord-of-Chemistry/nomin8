import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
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
      "Find out who your friends think is most likely to do absolutely anything.",
    accent: "from-purple-500/20 to-purple-900/5",
    symbol: "👀",
    players: "2–20 players",
  },
  {
    id: "impostor",
    name: "THE IMPOSTOR",
    category: "Trust issues",
    description:
      "One person doesn't know the secret word. Give clues, spot the impostor, and try not to expose yourself.",
    accent: "from-lime-400/20 to-lime-900/5",
    symbol: "🕵️",
    players: "3–20 players",
  },
];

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
        <p className="text-sm">Choosing the chaos...</p>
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
            className="mt-7 rounded-full bg-primary px-7 py-3 font-semibold text-white"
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
      <div className="pointer-events-none absolute -right-40 bottom-20 h-96 w-96 rounded-full bg-accent/10 blur-[130px]" />

      <Header />

      <main className="relative z-10 mx-auto flex w-full flex-1 flex-col justify-center px-5 py-16 sm:px-8 lg:px-12">
        <div className="mb-12 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/5 px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] text-accent">
            <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
            {room.group_name}
          </span>

          <h1 className="mt-7 font-heading text-4xl font-bold tracking-tight sm:text-6xl">
            Choose your <span className="text-primary-light">chaos.</span>
          </h1>

          <p className="mx-auto mt-5 text-sm leading-relaxed text-text-muted sm:text-base">
            Different games. Different kinds of betrayal. What are we playing
            today?
          </p>

          <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-text-subtle">
            {isAdmin
              ? "You're the host. Pick a game."
              : "Waiting for the host to choose a game..."}
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {GAME_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              disabled={!isAdmin || selecting}
              onClick={() => handleSelectMode(mode.id)}
              className={`group relative overflow-hidden rounded-[28px] border border-border bg-gradient-to-br ${mode.accent} p-7 text-left shadow-xl transition duration-300 hover:-translate-y-1 hover:border-primary/50 hover:shadow-2xl disabled:cursor-not-allowed disabled:hover:translate-y-0 sm:p-10`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-[0.18em] text-primary-light">
                    {mode.category}
                  </span>
                  <h2 className="mt-4 font-heading text-3xl font-black tracking-tight sm:text-4xl">
                    {mode.name}
                  </h2>
                </div>

                <span className="text-5xl transition duration-300 group-hover:scale-110">
                  {mode.symbol}
                </span>
              </div>

              <p className="mt-6 text-sm leading-relaxed text-text-muted sm:text-base">
                {mode.description}
              </p>

              <div className="mt-10 flex items-center justify-between border-t border-border/70 pt-5">
                <span className="text-xs font-semibold text-text-subtle">
                  {mode.players}
                </span>

                <span className="font-bold text-primary-light transition group-hover:translate-x-1">
                  {isAdmin ? "Choose game →" : "Host selects"}
                </span>
              </div>
            </button>
          ))}
        </div>

        {selecting && (
          <p className="mt-8 text-center text-sm text-primary-light">
            Setting up the game...
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="mt-8 rounded-xl border border-error/20 bg-error/10 p-4 text-center text-sm text-error"
          >
            {error}
          </p>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default GameModeSelection;
