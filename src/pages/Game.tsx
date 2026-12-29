import { useCallback, useEffect, useState } from "react";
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

  const allVoted = participants.length > 0 && voteCount >= participants.length;

  const progress = questions.length
    ? ((question?.question_order ?? 0) / questions.length) * 100
    : 0;

  const progressWidth = participants.length
    ? Math.min((voteCount / participants.length) * 100, 100)
    : 0;

  useEffect(() => {
    if (!roomId) return;

    let active = true;

    async function loadGame() {
      setLoading(true);
      setError("");

      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (!active) return;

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

      if (!active) return;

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

      if (!active) return;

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

      if (!active) return;

      if (questionError || !questionData?.length) {
        setError("Couldn't load the game questions.");
        setLoading(false);
        return;
      }

      setParticipants(participantData ?? []);
      setQuestions(questionData);
      setLoading(false);
    }

    loadGame();

    return () => {
      active = false;
    };
  }, [roomId]);

  // Room progression and status updates.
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
              if (data && !error) setRoom(data);
            });
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId]);

  // Reset voting state whenever the question changes.
  useEffect(() => {
    setSelectedId("");
    setSubmitted(false);
    setVoteCount(0);
    setResults([]);
  }, [question?.id]);

  const refreshRound = useCallback(
    async (questionId: string) => {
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

      const hasSubmitted =
        submissions?.some(
          (submission) => submission.voter_id === currentParticipant.id,
        ) ?? false;

      setSubmitted(hasSubmitted);

      if (hasSubmitted) {
        setSelectedId((previous) => previous);
      }

      if (count >= participants.length && participants.length > 0) {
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
    },
    [roomId, currentParticipant?.id, participants.length],
  );

  const loadFinalResults = useCallback(async () => {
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
  }, [roomId]);

  useEffect(() => {
    if (room?.status === "finished") {
      loadFinalResults();
    }
  }, [room?.status, loadFinalResults]);

  // Live votes and readiness.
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
  }, [roomId, question?.id, currentParticipant?.id, refreshRound]);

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

  // Shared compact header.
  const Header = ({ finished = false }: { finished?: boolean }) => (
    <header className="relative z-20 flex h-[62px] shrink-0 items-center justify-between border-b border-border bg-bg/90 px-4 backdrop-blur-xl sm:px-7">
      <button
        onClick={() => navigate("/")}
        className="font-heading text-xl font-black tracking-tight"
      >
        nomin8<span className="text-primary">.</span>
      </button>

      <div className="min-w-0 text-center">
        <p className="truncate text-xs font-semibold text-text-muted">
          {room?.group_name}
        </p>
        <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-text-subtle">
          {finished ? "Game complete" : "Live game"}
        </p>
      </div>

      <div
        className={`flex items-center gap-2 rounded-full border px-3 py-1.5 ${
          finished
            ? "border-accent/30 bg-accent/10 text-accent"
            : "border-success/20 bg-success/5 text-success"
        }`}
      >
        {!finished && <span className="h-1.5 w-1.5 rounded-full bg-success" />}
        <span className="text-[9px] font-black tracking-widest">
          {finished ? "FINISHED" : "LIVE"}
        </span>
      </div>
    </header>
  );

  if (loading) {
    return (
      <main className="grid min-h-[100svh] place-items-center bg-bg text-text">
        <div className="text-center">
          <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
          <p className="text-sm font-semibold">Getting the group together...</p>
        </div>
      </main>
    );
  }

  if (error && !room) {
    return (
      <main className="grid min-h-[100svh] place-items-center bg-bg px-6 text-center text-text">
        <div>
          <h1 className="font-heading text-3xl font-bold">Room unavailable.</h1>
          <p className="mt-3 text-sm text-text-muted">{error}</p>
          <button
            onClick={() => navigate("/")}
            className="mt-6 rounded-xl bg-primary px-6 py-3 font-bold text-white"
          >
            Back home
          </button>
        </div>
      </main>
    );
  }

  if (!room) return null;

  // EXPIRED ROOM
  if (room.status === "expired") {
    return (
      <main className="flex min-h-[100svh] flex-col bg-bg text-text">
        <Header finished />
        <section className="flex flex-1 items-center justify-center px-6 py-8">
          <div className="w-full rounded-3xl border border-border bg-surface p-8 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-error/10 text-error">
              <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none">
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  stroke="currentColor"
                  strokeWidth="1.7"
                />
                <path
                  d="M12 7V12L15 14"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <p className="mt-5 text-[10px] font-black tracking-[0.25em] text-error">
              ROOM EXPIRED
            </p>
            <h1 className="mt-2 font-heading text-3xl font-bold">Time's up.</h1>
            <p className="mt-3 text-sm leading-relaxed text-text-muted">
              This room expired after 30 minutes of inactivity. Start a new game
              whenever you're ready.
            </p>
            <button
              onClick={() => navigate("/")}
              className="mt-7 w-full rounded-xl bg-primary px-5 py-3.5 font-bold text-white"
            >
              Back home
            </button>
          </div>
        </section>
      </main>
    );
  }

  // FINAL RESULTS
  if (room.status === "finished") {
    const highestVotes = finalResults[0]?.vote_count ?? 0;
    const topPicks =
      highestVotes > 0
        ? finalResults.filter((result) => result.vote_count === highestVotes)
        : [];
    const topIds = new Set(topPicks.map((result) => result.nominee_id));
    const otherResults = finalResults.filter(
      (result) => !topIds.has(result.nominee_id),
    );

    return (
      <main className="flex h-[100svh] min-h-[560px] flex-col overflow-hidden bg-bg text-text">
        <Header finished />

        <section className="flex min-h-0 flex-1 flex-col gap-3 p-3 sm:p-5">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[9px] font-black tracking-[0.25em] text-accent">
                FINAL VERDICT
              </p>
              <h1 className="font-heading text-2xl font-black sm:text-3xl">
                That's a wrap<span className="text-primary">.</span>
              </h1>
            </div>
            <p className="text-xs text-text-muted">
              {questions.length} rounds · {finalResults.length} players
            </p>
          </div>

          {finalResultsLoading ? (
            <div className="grid flex-1 place-items-center rounded-2xl border border-border bg-surface text-sm text-text-muted">
              Loading final results...
            </div>
          ) : finalResultsError ? (
            <div className="grid flex-1 place-items-center rounded-2xl border border-border bg-surface p-6 text-center">
              <div>
                <p className="text-sm text-error">{finalResultsError}</p>
                <button
                  onClick={loadFinalResults}
                  className="mt-3 text-sm font-bold text-primary"
                >
                  Try again
                </button>
              </div>
            </div>
          ) : (
            <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[0.8fr_1.2fr]">
              <section className="flex min-h-[180px] flex-col items-center justify-center rounded-2xl border border-accent/30 bg-gradient-to-br from-accent/10 to-surface p-5 text-center">
                <p className="text-[9px] font-black tracking-[0.2em] text-accent">
                  {topPicks.length > 1
                    ? "JOINT MOST NOMINATED"
                    : topPicks.length === 1
                      ? "MOST NOMINATED"
                      : "NO NOMINATIONS"}
                </p>

                <div className="my-3 grid h-14 w-14 place-items-center rounded-2xl bg-accent/15 text-accent">
                  <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none">
                    <path
                      d="M12 3L14.8 8.6L21 9.5L16.5 13.9L17.6 20L12 17.1L6.4 20L7.5 13.9L3 9.5L9.2 8.6L12 3Z"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                {topPicks.length > 0 ? (
                  <>
                    <h2 className="font-heading text-2xl font-black leading-tight sm:text-3xl">
                      {topPicks.map((item) => item.nominee_name).join(" & ")}
                    </h2>
                    <p className="mt-2 text-xs text-text-muted">
                      {highestVotes}{" "}
                      {highestVotes === 1 ? "nomination" : "nominations"}
                    </p>
                  </>
                ) : (
                  <>
                    <h2 className="font-heading text-2xl font-bold">Nobody?</h2>
                    <p className="mt-2 text-xs text-text-muted">
                      Not a single nomination.
                    </p>
                  </>
                )}
              </section>

              <section className="flex min-h-0 flex-col rounded-2xl border border-border bg-surface p-4">
                <div className="mb-3 flex shrink-0 items-center justify-between">
                  <h2 className="font-heading text-lg font-bold">
                    The leaderboard
                  </h2>
                  <span className="text-[10px] text-text-subtle">
                    All nominations
                  </span>
                </div>

                <div className="grid min-h-0 content-start gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {finalResults.map((result, index) => {
                    const isTop = topIds.has(result.nominee_id);

                    return (
                      <div
                        key={result.nominee_id}
                        className={`flex min-w-0 items-center gap-3 rounded-xl border p-3 ${
                          isTop
                            ? "border-accent/30 bg-accent/5"
                            : "border-border bg-bg/60"
                        }`}
                      >
                        <span
                          className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-bold ${
                            isTop
                              ? "bg-accent text-bg"
                              : "bg-surface-hover text-text-muted"
                          }`}
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold">
                            {result.nominee_name}
                          </p>
                          <p className="mt-0.5 text-[10px] text-text-muted">
                            {result.vote_count}{" "}
                            {result.vote_count === 1 ? "vote" : "votes"}
                          </p>
                        </div>
                        <span className="text-sm font-bold tabular-nums">
                          {result.percentage}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          <div className="grid shrink-0 grid-cols-2 gap-2">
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
              className="rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white transition hover:bg-primary-hover"
            >
              Play again
            </button>
            <button
              onClick={() => navigate("/")}
              className="rounded-xl border border-border bg-surface px-4 py-3 text-sm font-bold transition hover:border-primary/50"
            >
              Back home
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (!question) return null;

  return (
    <main className="relative flex h-[100svh] min-h-[580px] flex-col overflow-hidden bg-bg text-text">
      <div className="pointer-events-none absolute -right-40 -top-40 h-96 w-96 rounded-full bg-primary/10 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 -left-40 h-96 w-96 rounded-full bg-accent/5 blur-[120px]" />

      <Header />

      <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-3 p-3 sm:gap-4 sm:p-4 lg:px-6 lg:py-4">
        {/* TOP HUD */}
        <section className="flex shrink-0 items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <p className="text-[9px] font-black tracking-[0.2em] text-primary sm:text-[10px]">
                ROUND {String(question.question_order).padStart(2, "0")}
                <span className="ml-2 font-medium tracking-normal text-text-subtle">
                  / {questions.length}
                </span>
              </p>
              <p className="text-[10px] font-bold tabular-nums text-text-muted">
                {Math.round(progress)}%
              </p>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-surface-hover">
              <div
                className="h-full rounded-full bg-primary transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div className="hidden shrink-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 sm:flex">
            <span className="text-xs text-text-muted">Players</span>
            <span className="text-sm font-bold tabular-nums">
              {participants.length}
            </span>
          </div>
        </section>

        {/* QUESTION AND VOTE STATUS */}
        <section className="grid shrink-0 gap-3 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="relative flex min-h-32.65 flex-col justify-center overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 via-surface to-surface px-5 py-5 sm:min-h-[165px] sm:px-7">
            <div className="pointer-events-none absolute -right-12 -top-20 h-48 w-48 rounded-full bg-primary/15 blur-3xl" />

            <div className="relative mb-2 flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              <p className="text-[9px] font-black tracking-[0.2em] text-primary-light">
                THE QUESTION
              </p>
            </div>

            <h1 className="relative font-heading text-xl font-black leading-tight sm:text-2xl lg:text-3xl xl:text-4xl">
              {question.question_text}
            </h1>
          </div>

          <aside className="flex items-center gap-4 rounded-2xl border border-border bg-surface px-4 py-3 lg:flex-col lg:items-stretch lg:justify-center lg:px-5">
            <div className="min-w-0 flex-1 lg:flex-none">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[9px] font-black tracking-[0.18em] text-text-subtle">
                  VOTES SUBMITTED
                </p>
                <p className="font-heading text-xl font-black tabular-nums text-accent">
                  {voteCount}
                  <span className="text-xs text-text-subtle">
                    /{participants.length}
                  </span>
                </p>
              </div>

              <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-hover">
                <div
                  className="h-full rounded-full bg-accent transition-all duration-500"
                  style={{ width: `${progressWidth}%` }}
                />
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 lg:mt-2">
              <div className="flex -space-x-1.5">
                {participants.slice(0, 5).map((participant) => (
                  <span
                    key={participant.id}
                    title={participant.display_name}
                    className="grid h-7 w-7 place-items-center rounded-lg border-2 border-surface bg-surface-hover text-[9px] font-bold text-text-muted"
                  >
                    {participant.display_name.charAt(0).toUpperCase()}
                  </span>
                ))}
              </div>
              {participants.length > 5 && (
                <span className="text-[9px] text-text-subtle">
                  +{participants.length - 5}
                </span>
              )}
            </div>
          </aside>
        </section>

        {/* MAIN GAME AREA */}
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface/70">
          {!allVoted ? (
            <>
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <h2 className="font-heading text-sm font-bold sm:text-base">
                    {submitted ? "Vote submitted" : "Choose your nominee"}
                  </h2>
                  <p className="mt-0.5 text-[10px] text-text-muted sm:text-xs">
                    {submitted
                      ? "Your choice is locked. Waiting for everyone else."
                      : "Select a player to cast your vote."}
                  </p>
                </div>

                <span className="shrink-0 rounded-full border border-border bg-bg px-3 py-1.5 text-[9px] font-bold text-text-muted">
                  {participants.length} PLAYERS
                </span>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                  {participants.map((participant, index) => {
                    const isSelected = selectedId === participant.id;
                    const isMe = participant.user_id === currentUserId;

                    return (
                      <button
                        key={participant.id}
                        type="button"
                        disabled={submitted || submitting}
                        onClick={() => handleVote(participant.id)}
                        className={`group relative flex min-h-[76px] items-center gap-3 rounded-xl border px-3 py-2 text-left transition-all duration-150 sm:min-h-[84px] ${
                          isSelected
                            ? "border-accent bg-accent/10 ring-1 ring-accent/30"
                            : "border-border bg-bg/70 hover:border-primary/60 hover:bg-primary/5"
                        } ${
                          submitted || submitting
                            ? "cursor-not-allowed"
                            : "cursor-pointer"
                        }`}
                      >
                        <span
                          className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl font-heading text-sm font-black transition-colors ${
                            isSelected
                              ? "bg-accent text-bg"
                              : "bg-surface-hover text-primary group-hover:bg-primary/15"
                          }`}
                        >
                          {participant.display_name.charAt(0).toUpperCase()}
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-bold sm:text-sm">
                            {participant.display_name}
                          </span>
                          {isMe && (
                            <span className="mt-1 block text-[9px] font-black tracking-wider text-primary">
                              YOU
                            </span>
                          )}
                        </span>

                        {isSelected && (
                          <svg
                            viewBox="0 0 20 20"
                            className="h-4 w-4 shrink-0 text-accent"
                            fill="none"
                          >
                            <path
                              d="M4 10L8 14L16 6"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-2.5 sm:px-5">
                <p className="text-[10px] text-text-subtle">
                  {submitted
                    ? "Your vote cannot be changed."
                    : "Votes remain private until everyone has voted."}
                </p>
                <span
                  className={`text-[10px] font-bold ${
                    submitted ? "text-success" : "text-text-muted"
                  }`}
                >
                  {submitted ? "VOTE LOCKED" : "AWAITING YOUR VOTE"}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
                <div>
                  <p className="text-[9px] font-black tracking-[0.2em] text-accent">
                    ROUND RESULTS
                  </p>
                  <h2 className="mt-0.5 font-heading text-base font-bold sm:text-lg">
                    The group has spoken.
                  </h2>
                </div>
                <span className="rounded-full bg-accent/10 px-3 py-1.5 text-[9px] font-black text-accent">
                  ALL VOTED
                </span>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
                {results.length === 0 ? (
                  <div className="grid h-full min-h-28 place-items-center text-xs text-text-muted">
                    Loading the results...
                  </div>
                ) : (
                  <div className="grid content-start gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {results.map((result, index) => {
                      const isWinner =
                        result.vote_count > 0 &&
                        result.vote_count === results[0]?.vote_count;

                      return (
                        <div
                          key={result.nominee_id}
                          className={`rounded-xl border p-3 ${
                            isWinner
                              ? "border-accent/30 bg-accent/5"
                              : "border-border bg-bg/60"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-xs font-black ${
                                isWinner
                                  ? "bg-accent text-bg"
                                  : "bg-surface-hover text-text-muted"
                              }`}
                            >
                              {isWinner ? "★" : index + 1}
                            </span>

                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold">
                                {result.nominee_name}
                              </p>
                              <p className="mt-0.5 text-[10px] text-text-muted">
                                {result.vote_count}{" "}
                                {result.vote_count === 1 ? "vote" : "votes"}
                              </p>
                            </div>

                            <p className="text-sm font-black tabular-nums">
                              {result.percentage}%
                            </p>
                          </div>

                          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-hover">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                isWinner ? "bg-accent" : "bg-primary/60"
                              }`}
                              style={{ width: `${result.percentage}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex shrink-0 flex-col gap-2 border-t border-border bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0">
                  <p className="text-xs font-bold">
                    {isAdmin
                      ? question.question_order === questions.length
                        ? "That's the final round."
                        : "Ready for the next round?"
                      : "Waiting for the host."}
                  </p>
                  <p className="mt-0.5 text-[10px] text-text-muted">
                    {isAdmin
                      ? "You control when everyone moves on."
                      : "The admin will move everyone forward."}
                  </p>
                </div>

                {isAdmin ? (
                  <button
                    onClick={handleAdvance}
                    disabled={advancing || results.length === 0}
                    className="shrink-0 rounded-xl bg-primary px-6 py-3 text-xs font-bold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {advancing
                      ? "Moving everyone..."
                      : question.question_order === questions.length
                        ? "Finish game"
                        : "Next question"}
                    {!advancing && <span className="ml-2">→</span>}
                  </button>
                ) : (
                  <span className="shrink-0 rounded-xl border border-border px-4 py-2.5 text-[10px] font-bold text-text-muted">
                    ADMIN CONTROLLED
                  </span>
                )}
              </div>
            </>
          )}
        </section>

        {error && (
          <div
            role="alert"
            className="shrink-0 rounded-xl border border-error/20 bg-error/5 px-4 py-2 text-xs text-error"
          >
            {error}
          </div>
        )}
      </div>
    </main>
  );
}

export default Game;
