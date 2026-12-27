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
  const [advancing, setAdvancing] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [finalResults, setFinalResults] = useState<Result[]>([]);
  const [finalResultsLoading, setFinalResultsLoading] = useState(false);
  const [finalResultsError, setFinalResultsError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const currentParticipant = participants.find(
    (participant) => participant.user_id === currentUserId,
  );

  const isAdmin = currentParticipant?.role === "admin";

  const question =
    questions.find(
      (item) => item.question_order === room?.current_question_order,
    ) ?? null;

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

      setRoom(roomData);

      if (roomData.status === "expired") {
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

  // Listen for room progression and status changes.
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
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          supabase
            .from("rooms")
            .select(
              "id, group_name, status, current_question_order, participant_limit",
            )
            .eq("id", roomId)
            .single()
            .then(({ data, error }) => {
              if (data && !error) {
                setRoom(data);
              }
            });
        }
      });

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

    const count = submissions?.length ?? 0;
    setVoteCount(count);

    setSubmitted(
      submissions?.some(
        (submission) => submission.voter_id === currentParticipant.id,
      ) ?? false,
    );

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
  }

  async function loadFinalResults() {
    if (!roomId) return;

    setFinalResultsLoading(true);
    setFinalResultsError("");

    const { data, error: resultError } = await supabase.rpc(
      "get_final_results",
      { p_room_id: roomId },
    );

    if (resultError) {
      console.error("Final results error:", resultError);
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
  async function handleAdvance() {
    if (!roomId || !isAdmin || advancing) return;

    setAdvancing(true);
    setError("");

    const { data, error: advanceError } = await supabase.rpc(
      "admin_advance_question",
      { p_room_id: roomId },
    );

    if (advanceError) {
      setError(advanceError.message);
      setAdvancing(false);
      return;
    }

    const response = data?.[0];

    if (response?.room_status === "finished") {
      setRoom((previous) =>
        previous ? { ...previous, status: "finished" } : previous,
      );
    }

    setAdvancing(false);
  }

  const progressWidth = participants.length
    ? (voteCount / participants.length) * 100
    : 0;

  if (loading) {
    return (
      <main className="min-h-screen grid place-items-center bg-bg text-text">
        <div className="text-center space-y-4">
          <div className="relative mx-auto h-12 w-12">
            <div className="absolute inset-0 rounded-2xl bg-primary/20 animate-pulse" />
            <div className="absolute inset-2 rounded-xl border-2 border-primary border-t-transparent animate-spin" />
          </div>
          <p className="font-heading text-sm font-semibold">
            Getting the group together...
          </p>
          <p className="text-xs text-text-subtle">
            The allegations are loading.
          </p>
        </div>
      </main>
    );
  }

  if (error && !room) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center gap-5 px-6 text-center bg-bg text-text">
        <span className="text-5xl">🫠</span>
        <h1 className="font-heading text-3xl font-bold">
          Well, this is awkward.
        </h1>
        <p className="text-text-muted">{error}</p>
        <button
          onClick={() => navigate("/")}
          className="rounded-xl bg-primary px-6 py-3 font-semibold text-white transition hover:bg-primary-hover"
        >
          Back home
        </button>
      </main>
    );
  }

  if (!room) return null;

  // EXPIRED ROOM SCREEN
  if (room.status === "expired") {
    return (
      <main className="relative grid min-h-screen place-items-center overflow-hidden bg-bg px-6 text-text">
        <div className="pointer-events-none absolute -top-32 right-0 h-96 w-96 rounded-full bg-primary/15 blur-[120px]" />

        <section className="relative w-full rounded-3xl border border-border bg-surface p-8 text-center sm:p-12">
          <div className="mb-6 text-6xl">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="64"
              height="64"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-label="Time out"
            >
              <circle cx="12" cy="12" r="9" />
              <polyline points="12 7 12 12 15.5 14" />
              <rect
                x="16"
                y="15"
                width="6"
                height="6"
                rx="1"
                fill="currentColor"
                stroke="none"
              />
              <line
                x1="18"
                y1="16.8"
                x2="18"
                y2="19.2"
                stroke="#ffffff"
                stroke-width="1.6"
              />
              <line
                x1="20"
                y1="16.8"
                x2="20"
                y2="19.2"
                stroke="#ffffff"
                stroke-width="1.6"
              />
            </svg>
          </div>

          <p className="text-xs font-bold tracking-[0.25em] text-error">
            ROOM EXPIRED
          </p>

          <h1 className="mt-4 font-heading text-3xl font-bold sm:text-5xl">
            Time's up<span className="text-primary">.</span>
          </h1>

          <p className="mt-4 text-sm leading-relaxed text-text-muted">
            This room expired after 30 minutes of inactivity. The game is no
            longer available, but you can always start a new one.
          </p>

          <button
            onClick={() => navigate("/")}
            className="mt-8 w-full rounded-xl bg-primary px-6 py-4 font-bold text-white transition hover:bg-primary-hover"
          >
            Back home ↗
          </button>
        </section>
      </main>
    );
  }

  // FINAL GAME SCREEN
  if (room.status === "finished") {
    const highestVotes = finalResults[0]?.vote_count ?? 0;

    const topPicks =
      highestVotes > 0
        ? finalResults.filter((result) => result.vote_count === highestVotes)
        : [];

    const topPickIds = new Set(topPicks.map((result) => result.nominee_id));

    const otherResults = finalResults.filter(
      (result) => !topPickIds.has(result.nominee_id),
    );

    return (
      <main className="relative flex min-h-screen flex-col overflow-hidden bg-bg text-text lg:h-[100svh] lg:min-h-[680px]">
        {/* BACKGROUND DECORATION */}
        <div className="pointer-events-none absolute -top-40 left-1/4 h-96 w-96 rounded-full bg-primary/15 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-40 right-0 h-96 w-96 rounded-full bg-accent/10 blur-[120px]" />

        {/* HEADER */}
        <header className="relative z-10 flex shrink-0 items-center justify-between border-b border-border px-5 py-4 sm:px-8 lg:px-12">
          <button
            onClick={() => navigate("/")}
            className="font-heading text-2xl font-bold tracking-tight"
          >
            nomin8<span className="text-primary">.</span>
          </button>

          <span className="rounded-full border border-accent/30 bg-accent/10 px-3 py-1.5 text-[10px] font-bold tracking-widest text-accent">
            GAME OVER
          </span>
        </header>

        {/* MAIN CONTENT */}
        <div className="relative z-10 flex w-full flex-1 flex-col px-5 py-5 sm:px-8 lg:min-h-0 lg:px-12 lg:py-5 xl:px-16">
          {/* TITLE */}
          <section className="mb-5 flex shrink-0 flex-col items-center text-center sm:mb-6">
            <p className="text-[10px] font-black tracking-[0.3em] text-accent sm:text-xs">
              THE FINAL VERDICT
            </p>

            <h1 className="mt-2 font-heading text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
              That's a wrap<span className="text-primary">.</span>
            </h1>

            <p className="mt-2 text-xs text-text-muted sm:text-sm">
              {room.group_name} survived all {questions.length} rounds.
              Friendship may never recover.
            </p>
          </section>

          {/* RESULTS AREA */}
          {finalResultsLoading ? (
            <div className="grid flex-1 place-items-center rounded-3xl border border-border bg-surface p-8 text-sm text-text-muted">
              Loading the final results...
            </div>
          ) : finalResultsError ? (
            <div className="grid flex-1 place-items-center rounded-3xl border border-border bg-surface p-8 text-center">
              <div>
                <p className="text-sm text-error">{finalResultsError}</p>
                <button
                  onClick={loadFinalResults}
                  className="mt-4 text-sm font-semibold text-primary hover:underline"
                >
                  Try again
                </button>
              </div>
            </div>
          ) : (
            <section className="grid flex-1 gap-4 lg:min-h-0 lg:grid-cols-[0.85fr_1.15fr]">
              {/* MOST NOMINATED SPOTLIGHT */}
              <div className="relative flex min-h-[280px] flex-col items-center justify-center overflow-hidden rounded-[2rem] border border-primary/40 bg-surface p-6 text-center sm:p-9 lg:min-h-0">
                <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-primary/20 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-accent/10 blur-3xl" />

                <div className="relative flex flex-col items-center">
                  <span className="rounded-full bg-accent/10 px-4 py-2 text-[10px] font-black tracking-[0.2em] text-accent">
                    {topPicks.length > 1
                      ? "JOINT MOST NOMINATED"
                      : topPicks.length === 1
                        ? "MOST NOMINATED"
                        : "NO NOMINATIONS"}
                  </span>

                  <div className="my-5 text-6xl sm:text-7xl">
                    {topPicks.length > 0 ? "👑" : "🫧"}
                  </div>

                  {topPicks.length > 0 ? (
                    <>
                      <h2 className="font-heading text-3xl font-bold leading-tight sm:text-4xl xl:text-5xl">
                        {topPicks.map((item) => item.nominee_name).join(" & ")}
                      </h2>

                      <p className="mt-3 text-sm text-text-muted">
                        {highestVotes}{" "}
                        {highestVotes === 1 ? "nomination" : "nominations"}
                      </p>

                      <p className="mt-5 min-w-xs text-sm leading-relaxed text-text-muted">
                        The group has spoken. These are the names that appeared
                        most often across all the allegations.
                      </p>
                    </>
                  ) : (
                    <>
                      <h2 className="font-heading text-3xl font-bold">
                        Nobody?
                      </h2>
                      <p className="mt-3 text-sm text-text-muted">
                        Not a single nomination. That's quite a plot twist.
                      </p>
                    </>
                  )}

                  <div className="mt-6 rotate-[-2deg] rounded-full bg-accent px-4 py-2 text-[10px] font-black tracking-widest text-bg">
                    THE GROUP HAS RECEIPTS
                  </div>
                </div>
              </div>

              {/* EVERYONE'S RESULTS */}
              <div className="flex min-h-0 flex-col rounded-[2rem] border border-border bg-surface/80 p-5 sm:p-6">
                <div className="mb-4 flex shrink-0 items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold tracking-[0.25em] text-primary">
                      THE GROUP'S RECEIPTS
                    </p>
                    <h2 className="mt-1 font-heading text-xl font-bold sm:text-2xl">
                      All the allegations.
                    </h2>
                  </div>

                  <span className="shrink-0 rounded-full border border-border bg-bg px-3 py-1.5 text-[10px] font-semibold text-text-muted">
                    {finalResults.length} players
                  </span>
                </div>

                <div className="grid content-start gap-2 sm:grid-cols-2 lg:min-h-0 lg:content-start lg:overflow-y-auto lg:pr-1">
                  {topPicks.map((result) => (
                    <div
                      key={result.nominee_id}
                      className="flex min-w-0 items-center gap-3 rounded-xl border border-accent/30 bg-accent/5 p-3"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-bg">
                        ★
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">
                          {result.nominee_name}
                        </p>
                        <p className="text-[10px] text-text-muted">
                          Most nominated
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="font-heading text-lg font-bold text-accent">
                          {result.percentage}%
                        </p>
                        <p className="text-[9px] text-text-subtle">
                          {result.vote_count} votes
                        </p>
                      </div>
                    </div>
                  ))}

                  {otherResults.map((result, index) => (
                    <div
                      key={result.nominee_id}
                      className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-bg/60 p-3 transition-colors hover:border-primary/40"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-hover font-heading text-xs font-bold text-text-muted">
                        {String(index + 2).padStart(2, "0")}
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {result.nominee_name}
                        </p>
                        <p className="text-[10px] text-text-muted">
                          {result.vote_count}{" "}
                          {result.vote_count === 1
                            ? "nomination"
                            : "nominations"}
                        </p>
                      </div>

                      <p className="font-heading text-base font-bold tabular-nums">
                        {result.percentage}%
                      </p>
                    </div>
                  ))}
                </div>

                {finalResults.length === 0 && (
                  <p className="py-8 text-center text-sm text-text-muted">
                    No results are available yet.
                  </p>
                )}

                <p className="mt-3 shrink-0 text-[10px] text-text-subtle">
                  Every nomination counts. No rankings, no competition.
                </p>
              </div>
            </section>
          )}

          {/* ACTIONS */}
          <section className="mt-5 grid shrink-0 gap-3 sm:grid-cols-2">
            <button
              onClick={() =>
                navigate("/create-room", {
                  state: {
                    groupName: room.group_name,
                    displayName: currentParticipant?.display_name ?? "",
                    participantLimit: room.participant_limit,
                    questionCount: questions.length,
                  },
                })
              }
              className="rounded-2xl bg-primary px-6 py-3.5 font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-primary-hover"
            >
              Run it back ↗
            </button>

            <button
              onClick={() => navigate("/")}
              className="rounded-2xl border border-border bg-surface px-6 py-3.5 font-bold transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:bg-surface-hover"
            >
              Back home
            </button>
          </section>
        </div>

        {/* FOOTER */}
        <footer className="relative z-10 shrink-0 border-t border-border px-5 py-3 text-center">
          <p className="text-[10px] text-text-subtle">
            Made for friends. Powered by WittySage.
          </p>
        </footer>
      </main>
    );
  }

  if (!question) return null;

  return (
    <main className="relative min-h-screen overflow-hidden bg-bg text-text">
      <div className="pointer-events-none absolute -top-40 right-0 h-96 w-96 rounded-full bg-primary/10 blur-[120px]" />
      <div className="pointer-events-none absolute left-0 top-[45%] h-80 w-80 rounded-full bg-accent/5 blur-[120px]" />

      {/* HEADER */}
      <header className="relative z-10 flex items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-8 lg:px-12">
        <div>
          <button
            onClick={() => navigate("/")}
            className="font-heading text-2xl font-bold tracking-tight"
          >
            nomin8<span className="text-primary">.</span>
          </button>
          <p className="mt-0.5 text-xs text-text-muted">
            The group chat: {room.group_name}
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-full border border-success/20 bg-success/5 px-3 py-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-50" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
          </span>
          <span className="text-[10px] font-bold tracking-widest text-success">
            LIVE
          </span>
        </div>
      </header>

      <div className="relative z-10 mx-auto w-full px-5 py-7 sm:px-8 sm:py-10 lg:px-12 xl:px-16">
        {/* ROUND PROGRESS */}
        <section className="mb-8">
          <div className="mb-3 flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold tracking-[0.25em] text-primary">
                ROUND {String(question.question_order).padStart(2, "0")}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {question.question_order} of {questions.length} questions
              </p>
            </div>

            <p className="font-heading text-sm font-bold tabular-nums text-text-muted">
              {Math.round(progress)}%
            </p>
          </div>

          <div className="h-1.5 overflow-hidden rounded-full bg-surface-hover">
            <div
              className="h-full rounded-full bg-primary transition-all duration-700"
              style={{ width: `${progress}%` }}
            />
          </div>
        </section>

        {/* QUESTION + GROUP STATUS */}
        <section className="grid items-stretch gap-5 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="relative flex min-h-[300px] flex-col justify-between overflow-hidden rounded-[2rem] border border-border bg-surface p-6 sm:p-9 lg:min-h-[360px] lg:p-12">
            <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-primary/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-accent/10 blur-3xl" />

            <div className="relative flex items-center gap-3">
              <span className="rounded-full bg-primary/15 px-3 py-1.5 text-[10px] font-black tracking-[0.2em] text-primary">
                THE QUESTION
              </span>
              <span className="text-xl text-accent">✳</span>
            </div>

            <div className="relative py-10 lg:py-12">
              <h1 className="font-heading text-3xl font-bold leading-[1.12] tracking-tight sm:text-5xl lg:text-6xl xl:text-7xl">
                {question.question_text}
              </h1>
            </div>

            <div className="relative flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-text-muted">
                {allVoted
                  ? "The votes are in. Time for the verdict."
                  : submitted
                    ? "Your choice is locked. The others are still deciding..."
                    : "Choose wisely. Or don't. We're judging either way."}
              </p>

              <span className="rotate-[-3deg] rounded-full bg-accent px-3 py-1.5 text-[10px] font-black tracking-wider text-bg">
                NO DEFENCE
              </span>
            </div>
          </div>

          {/* LIVE GROUP STATUS */}
          <aside className="flex flex-col justify-between rounded-[2rem] border border-border bg-surface p-6 sm:p-8">
            <div>
              <p className="text-[10px] font-bold tracking-[0.25em] text-text-subtle">
                THE GROUP
              </p>
              <h2 className="mt-2 font-heading text-2xl font-bold">
                {allVoted ? "Everyone's in." : "The votes are coming in."}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-text-muted">
                {allVoted
                  ? "All votes are locked. Let's see who got exposed."
                  : "Individual choices stay secret until everyone has voted."}
              </p>
            </div>

            <div className="mt-8">
              <div className="mb-3 flex items-end justify-between gap-3">
                <span className="text-xs font-semibold text-text-muted">
                  Votes submitted
                </span>
                <span className="font-heading text-3xl font-bold tabular-nums text-accent">
                  {voteCount}
                  <span className="text-lg text-text-subtle">
                    /{participants.length}
                  </span>
                </span>
              </div>

              <div className="h-3 overflow-hidden rounded-full bg-surface-hover">
                <div
                  className="h-full rounded-full bg-accent transition-all duration-700"
                  style={{ width: `${progressWidth}%` }}
                />
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {participants.map((participant) => {
                  const isMe = participant.user_id === currentUserId;

                  return (
                    <span
                      key={participant.id}
                      title={
                        isMe
                          ? `${participant.display_name} (You)`
                          : participant.display_name
                      }
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border font-heading text-xs font-bold ${
                        isMe
                          ? "border-accent/50 bg-accent/15 text-accent"
                          : "border-border bg-surface-hover text-text-muted"
                      }`}
                    >
                      {participant.display_name.charAt(0).toUpperCase()}
                    </span>
                  );
                })}
              </div>

              <p className="mt-3 text-[11px] text-text-subtle">
                {submitted
                  ? "✓ Your vote has been counted."
                  : "Your vote is still pending."}
              </p>
            </div>
          </aside>
        </section>

        {/* VOTING */}
        {!allVoted && (
          <section className="mt-10">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold tracking-[0.25em] text-primary">
                  MAKE YOUR MOVE
                </p>
                <h2 className="mt-1 font-heading text-2xl font-bold sm:text-3xl">
                  Who's your pick?
                </h2>
                <p className="mt-1 text-sm text-text-muted">
                  Tap a person to cast your vote. No take-backs.
                </p>
              </div>

              <span className="rounded-full border border-border bg-surface px-3 py-2 text-xs text-text-muted">
                {participants.length} players
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
              {participants.map((participant, index) => {
                const isSelected = selectedId === participant.id;
                const isMe = participant.user_id === currentUserId;

                return (
                  <button
                    key={participant.id}
                    type="button"
                    disabled={submitted || submitting}
                    onClick={() => handleVote(participant.id)}
                    className={`group relative flex min-h-36 flex-col items-center justify-center gap-3 overflow-hidden rounded-2xl border p-4 text-center transition-all duration-200 sm:min-h-40 ${
                      isSelected
                        ? "border-accent bg-accent/10 ring-1 ring-accent/40"
                        : "border-border bg-surface hover:-translate-y-1 hover:border-primary/60 hover:bg-surface-hover"
                    } ${
                      submitted || submitting
                        ? "cursor-not-allowed"
                        : "cursor-pointer"
                    }`}
                  >
                    <span className="absolute left-3 top-3 text-[10px] font-bold text-text-subtle">
                      {String(index + 1).padStart(2, "0")}
                    </span>

                    {isSelected && (
                      <span className="absolute right-3 top-3 text-sm font-bold text-accent">
                        ✓
                      </span>
                    )}

                    <div
                      className={`flex h-14 w-14 items-center justify-center rounded-2xl font-heading text-xl font-bold transition-all duration-200 ${
                        isSelected
                          ? "rotate-[-5deg] bg-accent text-bg"
                          : "bg-surface-hover text-primary group-hover:rotate-[-5deg] group-hover:bg-primary/20"
                      }`}
                    >
                      {participant.display_name.charAt(0).toUpperCase()}
                    </div>

                    <div className="w-full min-w-0">
                      <p className="truncate text-sm font-bold sm:text-base">
                        {participant.display_name}
                      </p>
                      {isMe && (
                        <span className="mt-1 inline-block rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
                          YOU
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {submitting && (
              <p className="mt-5 animate-pulse text-center text-sm font-semibold text-primary">
                Locking in your vote...
              </p>
            )}

            {submitted && (
              <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-success/30 bg-success/5 px-5 py-6 text-center">
                <span className="mb-2 text-2xl text-success">✓</span>
                <p className="font-heading font-bold text-success">
                  Your vote is locked in.
                </p>
                <p className="mt-1 text-xs text-text-muted">
                  Sit tight. Waiting for the rest of the group.
                </p>
              </div>
            )}
          </section>
        )}

        {/* RESULTS */}
        {allVoted && (
          <section className="mt-10">
            <div className="mb-7 text-center">
              <span className="inline-block rotate-[-2deg] rounded-full bg-accent px-3 py-1.5 text-[10px] font-black tracking-[0.2em] text-bg">
                THE VERDICT IS IN
              </span>

              <h2 className="mt-5 font-heading text-3xl font-bold sm:text-5xl">
                The group has spoken<span className="text-primary">.</span>
              </h2>

              <p className="mt-2 text-sm text-text-muted">
                Here's how the votes landed.
              </p>
            </div>

            {results.length === 0 ? (
              <div className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-text-muted">
                Loading the results...
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {results.map((result, index) => {
                  const isWinner =
                    result.vote_count > 0 &&
                    result.vote_count === results[0]?.vote_count;

                  return (
                    <div
                      key={result.nominee_id}
                      className={`rounded-2xl border p-4 sm:p-5 transition-all ${
                        isWinner
                          ? "border-accent/40 bg-accent/5"
                          : "border-border bg-surface"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-heading font-bold ${
                            isWinner
                              ? "bg-accent text-bg"
                              : "bg-surface-hover text-text-muted"
                          }`}
                        >
                          {isWinner ? "★" : index + 1}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold">
                            {result.nominee_name}
                            {isWinner && (
                              <span className="ml-2 text-[10px] font-black tracking-wider text-accent">
                                TOP PICK
                              </span>
                            )}
                          </p>

                          <p className="mt-1 text-xs text-text-muted">
                            {result.vote_count}{" "}
                            {result.vote_count === 1 ? "vote" : "votes"}
                          </p>
                        </div>

                        <p className="font-heading text-lg font-bold tabular-nums">
                          {result.percentage}%
                        </p>
                      </div>

                      <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface-hover">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${
                            isWinner ? "bg-accent" : "bg-primary/50"
                          }`}
                          style={{ width: `${result.percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ADMIN CONTROLS */}
            <section className="mt-8 rounded-4xl border border-border bg-surface p-6 sm:p-8">
              {isAdmin ? (
                <>
                  <p className="text-[10px] font-bold tracking-[0.25em] text-primary">
                    GAME CONTROL
                  </p>

                  <h3 className="mt-2 font-heading text-2xl font-bold sm:text-3xl">
                    {question.question_order === questions.length
                      ? "Ready to wrap things up?"
                      : "Ready for the next round?"}
                  </h3>

                  <p className="mt-2 text-sm text-text-muted">
                    Everyone has voted. You're in control of when the next
                    question begins.
                  </p>

                  <button
                    onClick={handleAdvance}
                    disabled={advancing || results.length === 0}
                    className="mt-6 w-full rounded-xl bg-primary px-5 py-4 font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto sm:min-w-64"
                  >
                    {advancing
                      ? "Moving everyone..."
                      : question.question_order === questions.length
                        ? "Finish game ↗"
                        : "Next question →"}
                  </button>
                </>
              ) : (
                <div className="text-center">
                  <p className="text-[10px] font-bold tracking-[0.25em] text-accent">
                    ADMIN CONTROLLED
                  </p>

                  <h3 className="mt-2 font-heading text-2xl font-bold">
                    The admin has the floor.
                  </h3>

                  <p className="mt-2 text-sm text-text-muted">
                    Your vote is in. Sit tight while the admin starts the next
                    round.
                  </p>
                </div>
              )}
            </section>
          </section>
        )}

        {error && (
          <p className="mt-6 rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-center text-sm text-error">
            {error}
          </p>
        )}

        <footer className="mt-12 border-t border-border py-6 text-center">
          <p className="font-heading text-sm font-bold">
            nomin8<span className="text-primary">.</span>
          </p>
          <p className="mt-1 text-[10px] tracking-widest text-text-subtle">
            A LITTLE CHAOS. A LOT OF OPINIONS.
          </p>
        </footer>
      </div>
    </main>
  );
}

export default Game;
