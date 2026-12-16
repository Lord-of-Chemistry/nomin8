import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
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

      if (copyTimeout.current) {
        clearTimeout(copyTimeout.current);
      }

      copyTimeout.current = setTimeout(() => {
        setCopied(false);
        copyTimeout.current = null;
      }, 2000);

      setError("");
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

      const { data: participantData, error: participantError } = await supabase
        .from("participants")
        .select("id, user_id, display_name, role")
        .eq("room_id", roomId)
        .order("joined_at", { ascending: true });

      if (participantError) throw participantError;

      setRoom(roomData);
      setParticipants(participantData ?? []);

      if (roomData.status === "playing") {
        navigate(`/room/${roomId}/game`, { replace: true });
        return;
      }

      if (["closed", "expired", "finished"].includes(roomData.status)) {
        setError(`This room is ${roomData.status}.`);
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

      navigate(`/room/${room.id}/game`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start game.");
    } finally {
      setStarting(false);
    }
  }

  const isCurrentAdmin = participants.some(
    (p) => p.role === "admin" && p.user_id === currentUserId,
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-text">
        Loading lobby...
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-text">
        <p>{error || "Room not found."}</p>
        <button onClick={() => navigate("/")}>Back home</button>
      </div>
    );
  }

  if (["closed", "expired", "finished"].includes(room.status)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-text px-5">
        <h1 className="text-3xl font-bold text-error">Room unavailable</h1>
        <p className="text-error">{error || `This room is ${room.status}.`}</p>
        <button onClick={() => navigate("/")} className="border background-bg">
          ← Back home
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col text-text">
      <Header />

      <main className="lg:w-[80%] w-full mx-auto px-5 py-12 flex-1">
        <p className="text-primary text-sm font-semibold tracking-widest uppercase">
          Room lobby
        </p>

        <div className="flex items-center flex-wrap gap-3 mt-3">
          <h1 className="font-heading text-3xl sm:text-5xl font-bold">
            {room.group_name}
          </h1>

          <button
            type="button"
            onClick={copyInviteLink}
            aria-label="Copy invitation link"
            title="Copy invitation link"
            className="text-text-muted hover:text-primary transition-colors p-2"
          >
            {copied ? (
              "✓"
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-label="Copy invite link"
              >
                <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
                <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
              </svg>
            )}
          </button>
        </div>

        {copied && (
          <p className="text-success text-xs mt-2">Invitation link copied!</p>
        )}

        <p className="text-text-muted mt-3">
          Waiting for everyone to join. The fun starts soon.
        </p>

        <section className="mt-10 rounded-2xl border border-border bg-surface p-5 sm:p-7">
          <div className="flex justify-between items-center gap-4">
            <h2 className="font-semibold text-lg">Players</h2>
            <span className="text-sm text-text-muted">
              {participants.length}/{room.participant_limit}
            </span>
          </div>

          <div className="w-full h-2 bg-background rounded-full mt-4 overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all"
              style={{
                width: `${Math.min(
                  100,
                  (participants.length / room.participant_limit) * 100,
                )}%`,
              }}
            />
          </div>

          <div className="mt-6 space-y-3">
            {participants.map((participant) => (
              <div
                key={participant.id}
                className="flex items-center justify-between rounded-xl bg-background px-4 py-3"
              >
                <span className="font-medium">
                  {participant.display_name}

                  {participant.role === "admin" && (
                    <span className="ml-2 text-xs text-primary">HOST</span>
                  )}

                  {participant.user_id === currentUserId && (
                    <span className="ml-2 text-xs text-text-muted">YOU</span>
                  )}
                </span>

                <span className="text-xs text-text-muted">
                  {participant.role === "admin" ? "Admin" : "Player"}
                </span>
              </div>
            ))}
          </div>

          {participants.length < 2 && (
            <p className="text-warning text-sm mt-5">
              You need {2 - participants.length} more player(s) to start.
            </p>
          )}

          <button
            onClick={handleStartGame}
            disabled={!isCurrentAdmin || participants.length < 2 || starting}
            className="w-full mt-7 rounded-xl bg-primary hover:bg-primary-hover text-white font-semibold py-4 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            {starting ? "Starting..." : "Start game"}
          </button>

          {!isCurrentAdmin && (
            <p className="text-center text-xs text-text-muted mt-3">
              Waiting for the host to start the game.
            </p>
          )}
        </section>

        {error && <p className="text-error text-sm mt-5">{error}</p>}
      </main>

      <Footer />
    </div>
  );
}

export default Lobby;
