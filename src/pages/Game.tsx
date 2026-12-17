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
  current_question_order: number;
  participant_limit: number;
};

type Question = {
  id: string;
  question_text: string;
  question_order: number;
};

type Result = {
  nominee_id: string;
  nominee_name: string;
  vote_count: number;
  percentage: number;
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
  const [results, setResults] = useState<Result[]>([]);
  const [finalResults, setFinalResults] = useState<Result[]>([]);
  const [finalResultsLoading, setFinalResultsLoading] = useState(false);
  const [finalResultsError, setFinalResultsError] = useState("");
  const [readyCount, setReadyCount] = useState(0);
  const [hasReadied, setHasReadied] = useState(false);
  const [readyLoading, setReadyLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const currentParticipant = participants.find(
    (p) => p.user_id === currentUserId,
  );

  const question =
    questions.find((q) => q.question_order === room?.current_question_order) ??
    null;

  const allVoted = participants.length > 0 && voteCount === participants.length;

  const progress = questions.length
    ? ((question?.question_order ?? 0) / questions.length) * 100
    : 0;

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
        .select(
          "id, group_name, status, current_question_order, participant_limit",
        )
        .eq("id", roomId)
        .single();

      if (roomError || !roomData) {
        setError("We couldn't find this room.");
        setLoading(false);
        return;
      }

      const { data: participantData, error: participantError } = await supabase
        .from("participants")
        .select("id, user_id, display_name, role, room_id, joined_at")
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

  // Listen for room progression.
  useEffect(() => {
    if (!roomId) return;

    const channel = supabase
      .channel(`room-updates-${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "rooms",
          filter: `id=eq.${roomId}`,
        },
        (payload) => {
          setRoom(payload.new as Room);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  // Reset state for each new question.
  useEffect(() => {
    setSelectedId("");
    setSubmitted(false);
    setVoteCount(0);
    setResults([]);
    setReadyCount(0);
    setHasReadied(false);
  }, [question?.id]);

  async function refreshRound(questionId: string) {
    if (!roomId || !currentParticipant) return;

    const { data: submissions, error: submissionError } = await supabase
      .from("vote_submissions")
      .select("voter_id")
      .eq("room_id", roomId)
      .eq("question_id", questionId);

    if (submissionError) {
      console.error(submissionError);
      return;
    }

    const count = submissions.length;
    setVoteCount(count);

    setSubmitted(submissions.some((s) => s.voter_id === currentParticipant.id));

    if (count === participants.length && participants.length > 0) {
      const { data, error: resultError } = await supabase.rpc(
        "get_round_results",
        { p_room_id: roomId },
      );

      if (!resultError) {
        setResults(data ?? []);
      } else {
        console.error(resultError);
      }
    } else {
      setResults([]);
    }

    const { data: readiness, error: readinessError } = await supabase
      .from("round_readiness")
      .select("participant_id")
      .eq("room_id", roomId)
      .eq("question_id", questionId);

    if (!readinessError) {
      setReadyCount(readiness.length);
      setHasReadied(
        readiness.some((r) => r.participant_id === currentParticipant.id),
      );
    }
  }

  async function loadFinalResults() {
    if (!roomId) return;

    setFinalResultsLoading(true);
    setFinalResultsError("");

    const { data, error } = await supabase.rpc("get_final_results", {
      p_room_id: roomId,
    });

    if (error) {
      console.error("Final results error:", error);
      setFinalResultsError("Couldn't load the final leaderboard.");
    } else {
      setFinalResults(data ?? []);
    }

    setFinalResultsLoading(false);
  }

  useEffect(() => {
    if (room?.status === "finished") {
      loadFinalResults();
    }
  }, [room?.status, roomId]);

  // Listen for live votes and readiness.
  useEffect(() => {
    if (!roomId || !question || !currentParticipant) return;

    refreshRound(question.id);

    const channel = supabase
      .channel(`round-updates-${roomId}-${question.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "vote_submissions",
          filter: `room_id=eq.${roomId}`,
        },
        () => refreshRound(question.id),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "round_readiness",
          filter: `room_id=eq.${roomId}`,
        },
        () => refreshRound(question.id),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId, question?.id, currentParticipant?.id]);

  // One-tap voting.
  async function handleVote(participantId: string) {
    if (!roomId || !question || submitted || submitting) return;

    setSelectedId(participantId);
    setSubmitting(true);
    setError("");

    const { error: submitError } = await supabase.rpc("submit_vote", {
      p_room_id: roomId,
      p_question_id: question.id,
      p_nominated_id: participantId,
    });

    if (submitError) {
      setSelectedId("");
      setError(submitError.message);
      setSubmitting(false);
      return;
    }

    setSubmitted(true);
    await refreshRound(question.id);
    setSubmitting(false);
  }

  // Ready for the next question.
  async function handleReady() {
    if (!roomId || hasReadied || readyLoading) return;

    setReadyLoading(true);
    setError("");

    const { data, error: readyError } = await supabase.rpc(
      "mark_ready_and_advance",
      { p_room_id: roomId },
    );

    if (readyError) {
      setError(readyError.message);
      setReadyLoading(false);
      return;
    }

    const response = data?.[0];

    if (response) {
      setReadyCount(response.ready_count);
      setHasReadied(true);

      if (response.room_status === "finished") {
        setRoom((previous) =>
          previous ? { ...previous, status: "finished" } : previous,
        );
      }
    }

    setReadyLoading(false);
  }

  if (loading) {
    return (
      <main className="min-h-screen grid place-items-center bg-bg text-text-muted">
        <div className="text-center space-y-3">
          <div className="w-9 h-9 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm">Getting the group together...</p>
        </div>
      </main>
    );
  }

  if (error && !room) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center bg-bg">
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

  if (!room) return null;

  if (room.status === "finished") {
    const winner = finalResults.find(
      (result) =>
        result.vote_count === finalResults[0]?.vote_count &&
        result.vote_count > 0,
    );

    return (
      <main className="min-h-screen bg-bg text-text px-5 py-10">
        <div className="mx-auto space-y-8">
          <header className="text-center space-y-3">
            <p className="font-heading text-xl font-bold">
              nomin8<span className="text-primary">.</span>
            </p>
            <div className="text-6xl py-4">🎉</div>
            <p className="text-primary text-xs font-bold tracking-[0.3em]">
              GAME COMPLETE
            </p>
            <h1 className="font-heading text-4xl sm:text-5xl font-bold">
              That's a wrap.
            </h1>
            <p className="text-text-muted">
              {room.group_name} survived all {questions.length} questions.
            </p>
          </header>

          {finalResultsLoading ? (
            <div className="text-center py-10 text-text-muted">
              Loading the final leaderboard...
            </div>
          ) : finalResultsError ? (
            <div className="text-center py-8 space-y-3">
              <p className="text-error">{finalResultsError}</p>
              <button
                onClick={loadFinalResults}
                className="text-primary hover:underline"
              >
                Try again
              </button>
            </div>
          ) : (
            <>
              {winner && (
                <section className="text-center rounded-3xl border border-primary/50 bg-primary/10 p-7 space-y-3">
                  <p className="text-primary text-xs font-bold tracking-widest">
                    {finalResults.filter(
                      (r) => r.vote_count === winner.vote_count,
                    ).length > 1
                      ? "TOP PICKS"
                      : "MOST NOMINATED"}
                  </p>
                  <div className="text-4xl">👑</div>
                  <h2 className="font-heading text-3xl font-bold">
                    {finalResults
                      .filter((r) => r.vote_count === winner.vote_count)
                      .map((r) => r.nominee_name)
                      .join(" & ")}
                  </h2>
                  <p className="text-text-muted text-sm">
                    {winner.vote_count} nominations
                  </p>
                </section>
              )}

              <section className="space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="font-heading text-xl font-bold">
                    Final leaderboard
                  </h2>
                  <span className="text-text-subtle text-xs">
                    {finalResults.length} players
                  </span>
                </div>

                {finalResults.map((result, index) => (
                  <div
                    key={result.nominee_id}
                    className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-4"
                  >
                    <span className="font-heading font-bold text-lg text-primary w-7">
                      {index + 1}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate">
                        {result.nominee_name}
                      </p>
                      <div className="mt-2 h-2 rounded-full bg-surface-hover overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${result.percentage}%` }}
                        />
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-heading font-bold">
                        {result.vote_count}
                      </p>
                      <p className="text-text-subtle text-xs">
                        {result.percentage}%
                      </p>
                    </div>
                  </div>
                ))}
              </section>
            </>
          )}
          <div className="space-y-3 mt-8">
            <button
              onClick={() =>
                navigate("/create-room", {
                  state: {
                    groupName: room.group_name,
                    displayName: currentParticipant?.display_name ?? "",
                    participantLimit: room.participant_limit,
                  },
                })
              }
              className="w-full rounded-xl bg-primary hover:bg-primary-hover text-white font-semibold py-4 transition-colors"
            >
              Play Again ↗
            </button>

            <button
              onClick={() => navigate("/")}
              className="w-full rounded-xl border border-border hover:bg-surface-hover text-text font-semibold py-3 transition-colors"
            >
              Back home
            </button>
          </div>

          <p className="text-center text-text-subtle text-xs">
            Made for friends. Powered by Nomin8.
          </p>
        </div>
      </main>
    );
  }

  if (!question) return null;

  return (
    <main className="min-h-screen bg-bg text-text px-4 py-5 sm:px-8 sm:py-8">
      <div className="max-w-5xl mx-auto space-y-8 sm:space-y-10">
        {/* Header */}
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="font-heading text-xl font-bold tracking-tight">
              nomin8<span className="text-primary">.</span>
            </p>
            <p className="text-text-muted text-xs mt-1">
              Playing with {room.group_name}
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
            </span>
            <span className="text-xs text-text-muted font-medium">LIVE</span>
          </div>
        </header>

        {/* Round progress */}
        <section className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-text-muted font-semibold tracking-widest">
              ROUND {String(question.question_order).padStart(2, "0")}
            </span>
            <span className="text-text-muted">
              {question.question_order} of {questions.length}
            </span>
          </div>

          <div className="h-1.5 rounded-full bg-surface-hover overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </section>

        {/* Question */}
        <section className="relative overflow-hidden rounded-3xl border border-border bg-surface px-6 py-9 sm:px-10 sm:py-12">
          <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-primary/10 blur-3xl pointer-events-none" />

          <div className="relative space-y-5">
            <div className="flex items-center gap-2">
              <span className="text-primary text-xs font-bold tracking-[0.25em]">
                THE QUESTION
              </span>
              <span className="h-px w-10 bg-primary/50" />
            </div>

            <h1 className="font-heading text-3xl text-center sm:text-5xl lg:text-6xl font-bold leading-[1.12] tracking-tight max-w-3xl">
              {question.question_text}
            </h1>

            <p className="text-text-muted text-sm sm:text-base">
              {allVoted
                ? "The votes are in. Let's see what everyone thinks."
                : submitted
                  ? "Your choice has been locked in. The group is deciding..."
                  : "Pick the person who fits the description best."}
            </p>
          </div>
        </section>

        {/* Voting */}
        {!allVoted && (
          <section className="space-y-5">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="font-heading text-xl sm:text-2xl font-bold">
                  Who's your pick?
                </h2>
                <p className="text-text-muted text-sm mt-1">
                  Tap a name to cast your vote.
                </p>
              </div>

              <span className="text-xs text-text-muted whitespace-nowrap">
                {participants.length} players
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {participants.map((participant) => {
                const isSelected = selectedId === participant.id;
                const isMe = participant.user_id === currentUserId;

                return (
                  <button
                    key={participant.id}
                    type="button"
                    disabled={submitted || submitting}
                    onClick={() => handleVote(participant.id)}
                    className={`group relative min-h-32 sm:min-h-40 rounded-2xl border p-4 flex flex-col items-center justify-center gap-3 text-center transition-all duration-200 ${
                      isSelected
                        ? "border-primary bg-primary/15 ring-1 ring-primary/50"
                        : "border-border bg-surface hover:border-primary/60 hover:bg-surface-hover hover:-translate-y-1"
                    } ${
                      submitted || submitting
                        ? "cursor-not-allowed"
                        : "cursor-pointer"
                    }`}
                  >
                    <div
                      className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center font-heading text-xl font-bold transition-colors ${
                        isSelected
                          ? "bg-primary text-white"
                          : "bg-surface-hover text-primary group-hover:bg-primary/20"
                      }`}
                    >
                      {participant.display_name.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 w-full">
                      <p className="font-semibold text-sm sm:text-base truncate">
                        {participant.display_name}
                      </p>
                      {isMe && (
                        <p className="text-text-subtle text-xs mt-1">You</p>
                      )}
                    </div>

                    {isSelected && (
                      <span className="absolute top-3 right-3 text-primary text-sm">
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {submitting && (
              <p className="text-primary text-sm text-center animate-pulse">
                Locking in your vote...
              </p>
            )}

            {submitted && (
              <div className="rounded-2xl border border-success/30 bg-success/5 px-4 py-4 text-center">
                <p className="text-success font-semibold text-sm">
                  ✓ Your vote is locked in
                </p>
                <p className="text-text-muted text-xs mt-1">
                  Sit tight. Waiting for the others.
                </p>
              </div>
            )}
          </section>
        )}

        {/* Voting progress */}
        {!allVoted && (
          <section className="rounded-2xl border border-border bg-surface p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm">Group progress</p>
                <p className="text-text-muted text-xs mt-1">
                  {submitted
                    ? "Your vote has been counted."
                    : "Votes are private."}
                </p>
              </div>
              <p className="font-heading font-bold text-primary text-lg tabular-nums">
                {voteCount}/{participants.length}
              </p>
            </div>

            <div className="h-2 rounded-full bg-surface-hover overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all duration-500"
                style={{
                  width: `${
                    participants.length
                      ? (voteCount / participants.length) * 100
                      : 0
                  }%`,
                }}
              />
            </div>
          </section>
        )}

        {/* Results */}
        {allVoted && (
          <section className="space-y-6">
            <div className="text-center space-y-2 py-3">
              <p className="text-primary text-xs font-bold tracking-[0.25em]">
                THE VERDICT
              </p>
              <h2 className="font-heading text-3xl sm:text-4xl font-bold">
                The group has spoken.
              </h2>
              <p className="text-text-muted text-sm">
                Here's how the votes landed.
              </p>
            </div>

            {results.length === 0 ? (
              <div className="rounded-2xl bg-surface border border-border p-6 text-center text-text-muted text-sm">
                Loading the results...
              </div>
            ) : (
              <div className="space-y-3">
                {results.map((result, index) => {
                  const isWinner =
                    result.vote_count > 0 &&
                    result.vote_count === results[0].vote_count;

                  return (
                    <div
                      key={result.nominee_id}
                      className={`rounded-2xl border p-4 sm:p-5 transition-all ${
                        isWinner
                          ? "border-primary/60 bg-primary/10"
                          : "border-border bg-surface"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center font-heading font-bold shrink-0 ${
                            isWinner
                              ? "bg-primary text-white"
                              : "bg-surface-hover text-text-muted"
                          }`}
                        >
                          {isWinner ? "★" : index + 1}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="font-semibold truncate">
                            {result.nominee_name}
                            {isWinner && (
                              <span className="text-primary text-xs ml-2">
                                TOP PICK
                              </span>
                            )}
                          </p>
                          <p className="text-text-muted text-xs mt-1">
                            {result.vote_count}{" "}
                            {result.vote_count === 1 ? "vote" : "votes"}
                          </p>
                        </div>

                        <p className="font-heading font-bold text-lg tabular-nums">
                          {result.percentage}%
                        </p>
                      </div>

                      <div className="mt-4 h-2 rounded-full bg-surface-hover overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${
                            isWinner ? "bg-primary" : "bg-primary/40"
                          }`}
                          style={{ width: `${result.percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Readiness */}
            <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-heading font-bold text-lg">
                    {question.question_order === questions.length
                      ? "One last thing..."
                      : "Keep it going?"}
                  </h3>
                  <p className="text-text-muted text-xs mt-1">
                    Everyone needs to be ready to continue.
                  </p>
                </div>

                <span className="text-primary font-bold text-lg tabular-nums">
                  {readyCount}/{participants.length}
                </span>
              </div>

              <div className="h-2 rounded-full bg-surface-hover overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{
                    width: `${
                      participants.length
                        ? (readyCount / participants.length) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>

              <button
                onClick={handleReady}
                disabled={hasReadied || readyLoading || results.length === 0}
                className="w-full rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold py-4 transition-all"
              >
                {readyLoading
                  ? "One moment..."
                  : hasReadied
                    ? "You're all set ✓"
                    : question.question_order === questions.length
                      ? "Finish the game"
                      : "Next question →"}
              </button>

              {hasReadied && (
                <p className="text-text-muted text-xs text-center">
                  You're ready. Waiting for the rest of the group.
                </p>
              )}
            </section>
          </section>
        )}

        {error && <p className="text-error text-sm text-center">{error}</p>}

        <footer className="text-center text-text-subtle text-xs pt-3 pb-5">
          Made for friends. Powered by Nomin8.
        </footer>
      </div>
    </main>
  );
}

export default Game;
