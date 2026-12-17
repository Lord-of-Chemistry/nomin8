import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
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

  useEffect(() => {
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

      if (roomError) {
        setError(roomError.message);
        setLoading(false);
        return;
      }

      setRoom(data);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: participant } = await supabase
          .from("participants")
          .select("role")
          .eq("room_id", roomId)
          .eq("user_id", user.id)
          .maybeSingle();

        setIsAdmin(participant?.role === "admin");
      }

      const { count, error: countError } = await supabase
        .from("participants")
        .select("id", { count: "exact", head: true })
        .eq("room_id", roomId);

      if (countError) {
        setError(countError.message);
      } else {
        setParticipantCount(count ?? 0);
      }

      setLoading(false);
    }

    fetchRoom();
  }, [roomId]);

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
        () => {
          refreshParticipantCount();
        },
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
          const updatedRoom = payload.new as Room;
          setRoom(updatedRoom);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId]);


  // Automatically move participants when the room fills or the game starts
  useEffect(() => {
    if (!room) return;

    // If the admin has started the game, go straight to Game.
    if (room.status === "playing") {
      navigate(`/room/${room.id}/game`, { replace: true });
      return;
    }

    // If the room is full, move everyone to the Lobby.
    if (
      room.status === "waiting" &&
      participantCount >= room.participant_limit
    ) {
      navigate(`/room/${room.id}/lobby`, { replace: true });
    }
  }, [room, participantCount, navigate]);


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
      setError(err instanceof Error ? err.message : "Could not close room.");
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
    } catch {
      setError("Could not copy link. Please copy it manually.");
    }
  }

  const capacity = room
    ? Math.min((participantCount / room.participant_limit) * 100, 100)
    : 0;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg text-text-muted">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" />
          <p className="text-sm">Getting your room ready...</p>
        </div>
      </div>
    );
  }

  if (room && ["closed", "expired"].includes(room.status)) {
    return (
      <div className="min-h-screen flex flex-col bg-bg">
        <Header />

        <main className="flex flex-1 items-center justify-center px-5 py-16 text-center">
          <div>
            <span className="inline-flex rounded-full border border-error/20 bg-error/10 px-4 py-2 text-xs font-bold uppercase tracking-widest text-error">
              Room unavailable
            </span>

            <h1 className="mt-6 font-heading text-4xl font-bold text-text sm:text-5xl">
              This room is {room.status}.
            </h1>

            <p className="mt-4 text-text-muted">
              This particular chaos has come to an end.
            </p>

            <button
              onClick={() => navigate("/")}
              className="mt-8 rounded-full bg-primary px-7 py-3 font-semibold text-white transition hover:bg-primary-hover"
            >
              Back to Home →
            </button>
          </div>
        </main>

        <Footer />
      </div>
    );
  }

  if (!room || error) {
    return (
      <div className="min-h-screen flex flex-col bg-bg">
        <Header />

        <main className="flex flex-1 items-center justify-center px-5 py-16 text-center">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-error">
              Something went wrong
            </p>

            <h1 className="mt-4 font-heading text-3xl font-bold text-text">
              We couldn't find your room.
            </h1>

            <p className="mt-3 text-sm text-text-muted">
              {error ||
                "This room may not exist or may no longer be available."}
            </p>

            <button
              onClick={() => navigate("/")}
              className="mt-7 rounded-full bg-primary px-7 py-3 font-semibold text-white transition hover:bg-primary-hover"
            >
              Back Home →
            </button>
          </div>
        </main>

        <Footer />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg">
      {/* Background decoration */}
      <div className="pointer-events-none absolute -left-40 top-32 h-96 w-96 rounded-full bg-primary/15 blur-[130px]" />
      <div className="pointer-events-none absolute -right-40 bottom-20 h-96 w-96 rounded-full bg-accent/5 blur-[130px]" />

      <Header />

      <main className="relative z-10 flex flex-1 items-center px-5 py-12 sm:px-8 lg:px-12 xl:px-16">
        <div className="mx-auto grid w-full items-center gap-12 lg:grid-cols-[1fr_0.9fr] lg:gap-16">
          {/* Left: Introduction */}
          <section className="relative">
            <div className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/5 px-4 py-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-accent">
                Room successfully created
              </span>
            </div>

            <h1 className="mt-7 font-heading text-5xl font-bold leading-[1.05] tracking-tight text-text sm:text-6xl xl:text-7xl">
              The group chat
              <br />
              is about to get
              <span className="relative ml-2 inline-block text-primary-light">
                dangerous.
                <svg
                  className="absolute -bottom-2 left-0 w-full"
                  viewBox="0 0 220 12"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 8C53 2 154 2 217 7"
                    stroke="#D7FF65"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="mt-7 text-base leading-relaxed text-text-muted sm:text-lg">
              Your room is ready. Now gather your suspects, share the invite and
              prepare for some questionable allegations.
            </p>

            <div className="mt-12 flex flex-wrap items-center gap-4">
              <div className="flex -space-x-3">
                {["W", "?", "!", "+"].map((item, index) => (
                  <div
                    key={index}
                    className={`flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-bg font-heading text-sm font-bold ${
                      index === 0
                        ? "bg-primary text-white"
                        : index === 1
                          ? "bg-accent text-bg"
                          : index === 2
                            ? "bg-surface-hover text-text"
                            : "bg-surface text-text-muted"
                    }`}
                  >
                    {item}
                  </div>
                ))}
              </div>

              <div>
                <p className="text-sm font-semibold text-text">
                  Your people belong here.
                </p>
                <p className="text-xs text-text-muted">
                  {room.participant_limit - participantCount} spots remaining
                </p>
              </div>
            </div>

            <div className="mt-12 hidden -rotate-2 rounded-2xl border border-border bg-surface p-5 shadow-lg sm:block">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary-light">
                A friendly warning
              </p>
              <p className="mt-3 font-heading text-xl font-bold text-text">
                No defence. No excuses. Just votes.
              </p>
              <p className="mt-2 text-sm text-text-muted">
                Whatever happens in Nomin8 stays in the group chat.
              </p>
            </div>
          </section>

          {/* Right: Invite panel */}
          <section className="relative w-full">
            <div className="absolute -right-3 -top-5 z-10 rotate-6 rounded-lg bg-accent px-4 py-2 shadow-lg sm:-right-5">
              <span className="font-heading text-xs font-bold uppercase tracking-wider text-bg">
                LET THE CHAOS BEGIN
              </span>
            </div>

            <div className="rounded-[28px] border border-border bg-surface/95 p-6 shadow-2xl backdrop-blur-xl sm:p-8 lg:p-10">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary-light">
                    Your room
                  </p>

                  <h2 className="mt-2 break-words font-heading text-3xl font-bold text-text sm:text-4xl">
                    {room.group_name}
                  </h2>
                </div>

                <div className="shrink-0 rounded-xl border border-success/20 bg-success/10 px-3 py-2">
                  <span className="flex items-center gap-2 text-xs font-bold text-success">
                    <span className="h-2 w-2 rounded-full bg-success" />
                    READY
                  </span>
                </div>
              </div>

              <div className="mt-8 rounded-2xl border border-border bg-bg p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-text-muted">
                    Your room code
                  </p>
                  <span className="text-xs text-text-subtle">Share this</span>
                </div>

                <p className="mt-4 break-all text-center font-heading text-3xl font-bold tracking-[0.16em] text-primary-light sm:text-4xl">
                  {room.room_code}
                </p>

                <button
                  onClick={copyInviteLink}
                  className={`mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-4 font-bold transition-all duration-200 ${
                    copied
                      ? "bg-success text-bg"
                      : "bg-primary text-white hover:-translate-y-0.5 hover:bg-primary-hover"
                  }`}
                >
                  {copied ? (
                    <>
                      <span aria-hidden="true">✓</span>
                      Invite link copied!
                    </>
                  ) : (
                    <>
                      <span aria-hidden="true">↗</span>
                      Copy invite link
                    </>
                  )}
                </button>

                <p className="mt-3 break-all text-center text-xs text-text-subtle">
                  {inviteLink}
                </p>
              </div>

              {/* Participant progress */}
              <div className="mt-8">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-text">
                      The gathering
                    </p>
                    <p className="mt-1 text-xs text-text-muted">
                      Waiting for your people to arrive.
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
                  className="mt-4 h-3 overflow-hidden rounded-full bg-bg"
                  role="progressbar"
                  aria-label="Room capacity"
                  aria-valuenow={participantCount}
                  aria-valuemin={0}
                  aria-valuemax={room.participant_limit}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-primary to-accent transition-all duration-500"
                    style={{ width: `${capacity}%` }}
                  />
                </div>

                <div className="mt-3 flex justify-between text-xs text-text-subtle">
                  <span>{participantCount} joined</span>
                  <span>
                    {Math.max(room.participant_limit - participantCount, 0)}{" "}
                    spots left
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="mt-8 flex flex-col gap-3">
                <button
                  onClick={() => navigate(`/room/${room.id}/lobby`)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 py-4 font-bold text-bg transition-all hover:-translate-y-0.5 hover:brightness-95"
                >
                  Enter the lobby
                  <span aria-hidden="true">→</span>
                </button>

                {isAdmin && (
                  <button
                    onClick={handleCloseRoom}
                    disabled={closing}
                    className="w-full rounded-xl border border-error/20 px-5 py-3 text-sm font-semibold text-error transition hover:bg-error/10 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {closing ? "Closing room..." : "Close this room"}
                  </button>
                )}
              </div>

              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl border border-error/20 bg-error/10 p-3 text-sm text-error"
                >
                  {error}
                </p>
              )}

              <p className="mt-6 text-center text-xs leading-relaxed text-text-subtle">
                Friends can join using the invite link or the room code.
                <br />
                The more, the messier.
              </p>
            </div>
          </section>
        </div>
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}

export default InviteRoom;
