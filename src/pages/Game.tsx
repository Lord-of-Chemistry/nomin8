import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";

type Participant = {
  id: string;
  display_name: string;
  role: string;
};

type Room = {
  id: string;
  group_name: string;
  status: string;
};

function Game() {
  const { roomId } = useParams();
  const navigate = useNavigate();

  const [room, setRoom] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const question =
    "Who's most likely to become famous and completely forget their friends?";

  useEffect(() => {
    if (!roomId) return;

    async function loadGame() {
      setLoading(true);
      setError("");

      const { data: roomData, error: roomError } = await supabase
        .from("rooms")
        .select("id, group_name, status")
        .eq("id", roomId)
        .single();

      if (roomError || !roomData) {
        setError("We couldn't find this room.");
        setLoading(false);
        return;
      }

      if (roomData.status !== "playing") {
        setError("This game isn't currently active.");
        setLoading(false);
        return;
      }

      const { data: participantData, error: participantError } = await supabase
        .from("participants")
        .select("id, display_name, role")
        .eq("room_id", roomId)
        .order("joined_at", { ascending: true });

      if (participantError) {
        setError("Couldn't load the participants.");
        setLoading(false);
        return;
      }

      setRoom(roomData);
      setParticipants(participantData ?? []);
      setLoading(false);
    }

    loadGame();
  }, [roomId]);

  if (loading) {
    return (
      <main className="min-h-screen grid place-items-center text-text-muted">
        Loading game...
      </main>
    );
  }

  if (error || !room) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-text-muted">{error || "Something went wrong."}</p>
        <button
          onClick={() => navigate("/")}
          className="text-primary hover:underline"
        >
          Back home
        </button>
      </main>
    );
  }

  const handleSubmit = () => {
    if (!selectedId || submitted) return;

    // Temporary frontend interaction.
    // Supabase vote submission comes next.
    setSubmitted(true);
  };

  return (
    <main className="min-h-screen px-5 py-8 sm:px-8">
      <div className="w-full lg:w-[80%] mx-auto space-y-8">
        {/* Header */}
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="text-primary font-bold tracking-widest text-sm">
              NOMIN8
            </p>
            <p className="text-text-muted text-sm mt-1">{room.group_name}</p>
          </div>

          <span className="text-xs px-3 py-2 rounded-full bg-surface border border-border text-success">
            ● LIVE GAME
          </span>
        </header>

        {/* Question progress */}
        <div className="flex justify-between text-xs text-text-muted">
          <span>QUESTION 01</span>
          <span>YOUR TURN</span>
        </div>

        {/* Question card */}
        <section className="bg-surface border border-border rounded-2xl p-6 sm:p-9 space-y-5">
          <p className="text-primary text-xs font-bold tracking-widest">
            WHO'S MOST LIKELY TO...
          </p>

          <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-text">
            {question}
          </h1>

          <p className="text-text-muted text-sm leading-relaxed">
            Choose one person. Your vote stays private until everyone has voted.
          </p>
        </section>

        {/* Participants */}
        <section className="space-y-4">
          <div>
            <h2 className="font-semibold text-lg">Make your nomination</h2>
            <p className="text-text-muted text-sm mt-1">
              Select one person from the group.
            </p>
          </div>

          <div className="space-y-3">
            {participants.map((participant) => {
              const isSelected = selectedId === participant.id;
              const isMe = participant.role === "admin";

              return (
                <button
                  key={participant.id}
                  type="button"
                  disabled={submitted}
                  onClick={() => setSelectedId(participant.id)}
                  className={`w-full flex items-center justify-between gap-3 p-4 rounded-xl border text-left transition-all ${
                    isSelected
                      ? "border-primary bg-primary/10"
                      : "border-border bg-surface hover:border-primary/50"
                  } ${submitted ? "cursor-not-allowed opacity-80" : ""}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-surface-hover flex items-center justify-center font-semibold shrink-0">
                      {participant.display_name.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {participant.display_name}
                        {isMe && (
                          <span className="text-text-muted text-xs ml-2">
                            You
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                      isSelected
                        ? "border-primary bg-primary text-white"
                        : "border-muted"
                    }`}
                  >
                    {isSelected && <span className="text-xs">✓</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Submit */}
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!selectedId || submitted}
          className="w-full rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold py-4 transition-colors"
        >
          {submitted ? "Vote submitted ✓" : "Submit vote"}
        </button>

        {submitted && (
          <p className="text-center text-success text-sm">
            Your nomination has been recorded locally. Waiting for everyone
            else...
          </p>
        )}

        <p className="text-center text-text-subtle text-xs">
          Made for friends. Powered by Nomin8.
        </p>
      </div>
    </main>
  );
}

export default Game;
