import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";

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

  const [copiedshare, setCopiedShare] = useState(false);

  const inviteUrl = `${window.location.origin}/join/${room?.room_code}`;

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      setError("Could not copy invitation link.");
    }
  }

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

  async function shareInvite() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join ${room?.group_name} on Nomin8`,
          text: `Come join our Nomin8 room! Room code: ${room?.room_code}`,
          url: inviteLink,
        });
      } catch (error) {
        if (error instanceof Error && error.name !== "AbortError") {
          setError("Unable to share the invitation.");
        }
      }
    } else {
      await copyInviteLink();
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-text-muted">
        Loading your room...
      </div>
    );
  }

  if (room && ["closed", "expired"].includes(room.status)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center">
        <h1 className="text-3xl font-bold text-text">Room {room.status}</h1>
        <p className="text-text-muted mt-3">
          This room is no longer available.
        </p>
        <button
          onClick={() => navigate("/")}
          className="bg-primary text-text px-6 py-3 rounded-md mt-6"
        >
          Back Home
        </button>
      </div>
    );
  }

  if (!room || error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-red-400">{error || "Room not found."}</p>
        <button onClick={() => navigate("/")}>Back Home</button>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="h-20 flex items-center border-b border-border px-6">
        <h2 className="font-heading text-3xl text-text font-bold">
          nomin8<span className="text-primary">.</span>
        </h2>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full bg-surface rounded-xl p-6 sm:p-8 text-center">
          <p className="text-primary-light text-sm font-semibold">
            YOUR ROOM IS READY
          </p>

          <h1 className="font-heading text-3xl sm:text-4xl font-bold text-text mt-3">
            {room.group_name}
          </h1>

          <p className="text-text-muted text-sm mt-3">
            Invite your friends to join the chaos.
          </p>

          <div className="bg-background rounded-lg p-5 mt-8">
            <p className="text-text-subtle text-xs uppercase tracking-widest">
              Room Code
            </p>

            <p className="text-primary-light text-3xl sm:text-4xl font-bold tracking-[0.2em] mt-3">
              {room.room_code}
            </p>
          </div>

          <div className="flex justify-between text-sm text-text-muted mt-6">
            <span>Participants</span>
            <span className="text-text font-semibold">
              {participantCount} / {room.participant_limit}
            </span>
          </div>

          <div className="w-full h-2 bg-background rounded-full mt-2 overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all"
              style={{
                width: `${Math.min(
                  (participantCount / room.participant_limit) * 100,
                  100,
                )}%`,
              }}
            />
          </div>

          <div className="flex flex-col gap-3 mt-8">
            <button
              onClick={copyInviteLink}
              className="w-full rounded-md bg-primary px-4 py-3 text-text font-medium hover:bg-primary-light transition-colors"
            >
              {copied ? "Link Copied ✓" : "Copy Invite Link"}
            </button>

            {isAdmin && (
              <button
                onClick={handleCloseRoom}
                disabled={closing}
                className="w-full rounded-md border border-red-400/40 px-4 py-3 text-red-400 font-medium hover:bg-red-400/10 transition-colors disabled:opacity-50"
              >
                {closing ? "Closing Room..." : "Close Room"}
              </button>
            )}

            <button
              onClick={() => navigate(`/room/${room.id}/lobby`)}
              className="w-full rounded-md px-4 py-3 text-text-muted font-medium hover:text-text transition-colors"
            >
              Enter Lobby →
            </button>
          </div>

          <p className="text-xs text-text-subtle mt-6">
            Your friends can join using the link or room code.
          </p>
        </div>
      </main>
    </div>
  );
}

export default InviteRoom;
