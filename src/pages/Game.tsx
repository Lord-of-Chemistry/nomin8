import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";

type Participant = {
  id: string;
  user_id: string;
  display_name: string;
  role: string;
};

type Room = {
  id: string;
  group_name: string;
  status: string;
};

type Question = {
  id: string;
  question_text: string;
  question_order: number;
};

function Game() {
  const { roomId } = useParams();
  const navigate = useNavigate();

  const [room, setRoom] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [voteCount, setVoteCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const question = questions[0] ?? null;

  const currentParticipant = participants.find(
    (participant) => participant.user_id === currentUserId,
  );

  // Load room, participants, user and questions.
  useEffect(() => {
    if (!roomId) return;

    async function loadGame() {
      setLoading(true);
      setError("");

      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user) {
        setError("Please reconnect to your room.");
        setLoading(false);
        return;
      }

      setCurrentUserId(userData.user.id);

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
        .select("id, user_id, display_name, role")
        .eq("room_id", roomId)
        .order("joined_at", { ascending: true });

      if (participantError) {
        setError("Couldn't load participants.");
        setLoading(false);
        return;
      }

      const { data: questionData, error: questionError } = await supabase
        .from("questions")
        .select("id, question_text, question_order")
        .eq("room_id", roomId)
        .order("question_order", { ascending: true });

      if (questionError || !questionData?.length) {
        setError("Couldn't load the game questions.");
        setLoading(false);
        return;
      }

      setRoom(roomData);
      setParticipants(participantData ?? []);
      setQuestions(questionData);
      setLoading(false);
    }

    loadGame();
  }, [roomId]);

  // Load submission count and listen for new submissions.
  useEffect(() => {
    if (!roomId || !question || !currentParticipant) return;

    let active = true;

    async function loadSubmissions() {
      const { data, error: submissionError } = await supabase
        .from("vote_submissions")
        .select("voter_id")
        .eq("room_id", roomId!)
        .eq("question_id", question!.id);

      if (submissionError) {
        console.error(submissionError);
        return;
      }

      if (!active) return;

      setVoteCount(data.length);
      setSubmitted(
        data.some(
          (submission) => submission.voter_id === currentParticipant!.id,
        ),
      );
    }

    loadSubmissions();

    const channel = supabase
      .channel(`vote-submissions-${roomId}-${question.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "vote_submissions",
          filter: `room_id=eq.${roomId}`,
        },
        () => {
          loadSubmissions();
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [roomId, question?.id, currentParticipant?.id]);

  async function handleSubmit() {
    if (!roomId || !question || !selectedId || submitted || submitting) {
      return;
    }

    setSubmitting(true);
    setError("");

    const { error: submitError } = await supabase.rpc("submit_vote", {
      p_room_id: roomId,
      p_question_id: question.id,
      p_nominated_id: selectedId,
    });

    if (submitError) {
      setError(submitError.message);
      setSubmitting(false);
      return;
    }

    setSubmitted(true);
    setVoteCount((count) => count + 1);
    setSubmitting(false);
  }

  if (loading) {
    return (
      <main className="min-h-screen grid place-items-center text-text-muted">
        Loading game...
      </main>
    );
  }

  if (error && !room) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-text-muted">{error}</p>
        <button
          onClick={() => navigate("/")}
          className="text-primary hover:underline"
        >
          Back home
        </button>
      </main>
    );
  }

  if (!room || !question) return null;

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

        {/* Progress */}
        <div className="flex justify-between text-xs text-text-muted">
          <span>
            QUESTION {String(question.question_order).padStart(2, "0")}
            {" / "}
            {String(questions.length).padStart(2, "0")}
          </span>

          <span>{submitted ? "VOTE SUBMITTED" : "YOUR TURN"}</span>
        </div>

        {/* Question */}
        <section className="bg-surface border border-border rounded-2xl p-6 sm:p-9 space-y-5">
          <p className="text-primary text-xs font-bold tracking-widest">
            WHO'S MOST LIKELY TO...
          </p>

          <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-text">
            {question.question_text}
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
              const isMe = participant.user_id === currentUserId;

              return (
                <button
                  key={participant.id}
                  type="button"
                  disabled={submitted || isMe || submitting}
                  onClick={() => setSelectedId(participant.id)}
                  className={`w-full flex items-center justify-between gap-3 p-4 rounded-xl border text-left transition-all ${
                    isSelected
                      ? "border-primary bg-primary/10"
                      : "border-border bg-surface hover:border-primary/50"
                  } ${
                    submitted || isMe ? "cursor-not-allowed opacity-60" : ""
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-surface-hover flex items-center justify-center font-semibold shrink-0">
                      {participant.display_name.charAt(0).toUpperCase()}
                    </div>

                    <p className="font-medium truncate">
                      {participant.display_name}

                      {isMe && (
                        <span className="text-text-muted text-xs ml-2">
                          You
                        </span>
                      )}
                    </p>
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
          disabled={!selectedId || submitted || submitting}
          className="w-full rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold py-4 transition-colors"
        >
          {submitting
            ? "Submitting..."
            : submitted
              ? "Vote submitted ✓"
              : "Submit vote"}
        </button>

        {/* Live vote progress */}
        <section className="bg-surface border border-border rounded-xl p-5 space-y-3">
          <div className="flex justify-between items-center">
            <p className="text-sm font-medium">Group progress</p>

            <p className="text-primary font-semibold text-sm">
              {voteCount}/{participants.length}
            </p>
          </div>

          <div className="w-full h-2 rounded-full bg-surface-hover overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-300"
              style={{
                width: `${
                  participants.length
                    ? (voteCount / participants.length) * 100
                    : 0
                }%`,
              }}
            />
          </div>

          <p className="text-text-muted text-xs">
            {submitted
              ? "Your vote is in. Waiting for everyone else..."
              : "Your nomination is still private."}
          </p>
        </section>

        {error && <p className="text-error text-sm text-center">{error}</p>}

        <p className="text-center text-text-subtle text-xs">
          Made for friends. Powered by Nomin8.
        </p>
      </div>
    </main>
  );
}

export default Game;
