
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
        navigate(`/room/${roomId}/game`, { replace: true });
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

      navigate(`/room/${roomId}/game`);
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

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-text-muted">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" />
          <p className="text-sm">Gathering your people...</p>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header />
        <main className="flex flex-1 flex-col items-center justify-center px-5 text-center">
          <p className="text-sm font-bold uppercase tracking-widest text-error">
            Room not found
          </p>
          <h1 className="mt-4 font-heading text-3xl font-bold text-text">
            Well, this is awkward.
          </h1>
          <p className="mt-3 text-sm text-text-muted">
            {error || "We couldn't find this room."}
          </p>
          <button
            onClick={() => navigate("/")}
            className="mt-7 rounded-full bg-primary px-7 py-3 font-semibold text-white transition hover:bg-primary-hover"
          >
            Back home →
          </button>
        </main>
        <Footer />
      </div>
    );
  }

  if (["closed", "expired", "finished"].includes(room.status)) {
    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <Header />
        <main className="flex flex-1 flex-col items-center justify-center px-5 text-center">
          <span className="rounded-full border border-error/20 bg-error/10 px-4 py-2 text-xs font-bold uppercase tracking-widest text-error">
            Room unavailable
          </span>
          <h1 className="mt-6 font-heading text-4xl font-bold text-text">
            This room is {room.status}.
          </h1>
          <p className="mt-3 text-text-muted">
            This particular chaos has come to an end.
          </p>
          <button
            onClick={() => navigate("/")}
            className="mt-8 rounded-full bg-primary px-7 py-3 font-semibold text-white transition hover:bg-primary-hover"
          >
            Back home →
          </button>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg text-text">
      {/* Background decoration */}
      <div className="pointer-events-none absolute -left-40 top-40 h-96 w-96 rounded-full bg-primary/15 blur-[130px]" />
      <div className="pointer-events-none absolute -right-40 bottom-20 h-96 w-96 rounded-full bg-accent/5 blur-[130px]" />

      <Header />

      <main className="relative z-10 mx-auto flex w-full flex-1 flex-col justify-center px-5 py-12 sm:px-8 lg:px-12 xl:px-16">
        {/* Page heading */}
        <div className="mb-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/5 px-4 py-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-accent">
                Waiting room
              </span>
            </div>

            <h1 className="mt-6 wrap-break font-heading text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              {room.group_name}
              <span className="text-primary-light">.</span>
            </h1>

            <p className="mt-4 text-sm leading-relaxed text-text-muted sm:text-base">
              The people are gathering. The accusations are loading.
              Everyone needs to be here before the madness begins.
            </p>
          </div>

          <button
            type="button"
            onClick={copyInviteLink}
            className="flex w-fit shrink-0 items-center gap-3 rounded-xl border border-border bg-surface px-5 py-3 text-sm font-semibold text-text transition hover:border-primary/50 hover:bg-surface-hover"
          >
            {copied ? (
              <>
                <span className="text-success">✓</span>
                Link copied!
              </>
            ) : (
              <>
                <span className="text-primary-light">↗</span>
                Invite friends
              </>
            )}
          </button>
        </div>

        <div className="grid items-start gap-8 lg:grid-cols-[1fr_0.72fr]">
          {/* Participants */}
          <section className="rounded-[28px] border border-border bg-surface/90 p-5 shadow-xl sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary-light">
                  The lineup
                </p>
                <h2 className="mt-2 font-heading text-2xl font-bold sm:text-3xl">
                  Who's here?
                </h2>
              </div>

              <div className="rounded-xl border border-border bg-bg px-4 py-2 text-right">
                <p className="font-heading text-2xl font-bold tabular-nums text-text">
                  {participantCount}
                  <span className="text-text-subtle">
                    /{participantLimit}
                  </span>
                </p>
                <p className="text-[10px] font-bold uppercase tracking-widest text-text-muted">
                  Players
                </p>
              </div>
            </div>

            {/* Capacity */}
            <div className="mt-7">
              <div className="h-2.5 overflow-hidden rounded-full bg-bg">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary to-accent transition-all duration-500"
                  style={{ width: `${capacity}%` }}
                />
              </div>
              <div className="mt-3 flex justify-between text-xs text-text-subtle">
                <span>{participantCount} joined</span>
                <span>{remainingSpots} spots remaining</span>
              </div>
            </div>

            {/* Player list */}
            <div className="mt-8 space-y-3">
              {participants.map((participant, index) => {
                const isYou = participant.user_id === currentUserId;
                const isHost = participant.role === "admin";

                return (
                  <div
                    key={participant.id}
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-bg/70 px-4 py-4 transition hover:border-primary/30 hover:bg-bg sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-heading text-lg font-bold ${
                          isYou
                            ? "bg-primary text-white"
                            : index % 3 === 0
                              ? "bg-accent text-bg"
                              : index % 3 === 1
                                ? "bg-primary/20 text-primary-light"
                                : "bg-surface-hover text-text"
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
                            <span className="ml-2 text-xs font-medium text-primary-light">
                              YOU
                            </span>
                          )}
                        </p>
                        <p className="mt-1 text-xs text-text-muted">
                          {isHost ? "The host" : "Player"}
                        </p>
                      </div>
                    </div>

                    {isHost && (
                      <span className="shrink-0 rounded-full border border-accent/20 bg-accent/10 px-3 py-1 text-[10px] font-bold tracking-wider text-accent">
                        HOST
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {remainingSpots > 0 && (
              <div className="mt-3 flex items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-bg text-xl text-text-subtle">
                  +
                </div>
                <div>
                  <p className="text-sm font-semibold text-text-muted">
                    More chaos incoming
                  </p>
                  <p className="text-xs text-text-subtle">
                    {remainingSpots} more{" "}
                    {remainingSpots === 1 ? "person" : "people"} can join.
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Game controls */}
          <aside className="space-y-5">
            <div className="relative overflow-hidden rounded-[28px] border border-border bg-surface p-6 shadow-xl sm:p-8">
              <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-primary/15 blur-3xl" />

              <div className="relative">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary-light">
                  Before we begin
                </p>

                <h2 className="mt-3 font-heading text-3xl font-bold leading-tight">
                  Ready to expose your friends?
                </h2>

                <p className="mt-4 text-sm leading-relaxed text-text-muted">
                  Get everyone into the room. Once the host starts, the voting
                  begins and there is no taking back those opinions.
                </p>

                <div className="mt-7 rounded-2xl border border-border bg-bg p-5">
                  <p className="text-xs font-bold uppercase tracking-widest text-text-subtle">
                    Room code
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className="break-all font-heading text-2xl font-bold tracking-[0.15em] text-primary-light sm:text-3xl">
                      {room.room_code}
                    </span>
                    <button
                      type="button"
                      onClick={copyInviteLink}
                      aria-label="Copy invitation link"
                      className="shrink-0 rounded-lg bg-surface p-3 text-text-muted transition hover:bg-surface-hover hover:text-text"
                    >
                      {copied ? "✓" : "↗"}
                    </button>
                  </div>
                  <p className="mt-3 break-all text-xs text-text-subtle">
                    {inviteLink}
                  </p>
                </div>

                {isCurrentAdmin ? (
                  <>
                    <button
                      onClick={handleStartGame}
                      disabled={participantCount < 2 || starting}
                      className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 py-4 font-bold text-bg transition hover:-translate-y-0.5 hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
                    >
                      {starting ? "Starting game..." : "Start the game"}
                      {!starting && <span aria-hidden="true">→</span>}
                    </button>

                    <p className="mt-3 text-center text-xs text-text-subtle">
                      {participantCount < 2
                        ? "You need at least 2 players to start."
                        : "Everyone's here? Let the chaos begin."}
                    </p>
                  </>
                ) : (
                  <div className="mt-7 rounded-xl border border-primary/20 bg-primary/10 px-4 py-4 text-center">
                    <span className="text-sm font-semibold text-primary-light">
                      Waiting for the host to start...
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Small reminder */}
            <div className="rotate-[1deg] rounded-2xl border border-accent/20 bg-accent/5 p-5">
              <p className="font-heading text-lg font-bold text-accent">
                A little reminder:
              </p>
              <p className="mt-2 text-sm leading-relaxed text-text-muted">
                Friendship is temporary. The screenshots are forever.
              </p>
            </div>
          </aside>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-6 rounded-xl border border-error/20 bg-error/10 p-4 text-sm text-error"
          >
            {error}
          </p>
        )}
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}

export default Lobby;
