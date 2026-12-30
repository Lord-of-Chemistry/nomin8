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
  const [showRecap, setShowRecap] = useState(false);
  const [recapTransition, setRecapTransition] = useState(false);
  const [memoryIndex, setMemoryIndex] = useState(0);
  const [memoryResults, setMemoryResults] = useState<
    { question_id: string; question_text: string; question_order: number; results: Result[] }[]
  >([]);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [memoryError, setMemoryError] = useState("");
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

  const loadMemoryResults = useCallback(async () => {
    if (!roomId) return;

    setMemoryLoading(true);
    setMemoryError("");

    const { data, error: memoryQueryError } = await supabase.rpc(
      "get_question_memory_results",
      { p_room_id: roomId },
    );

    if (memoryQueryError) {
      console.error("Memory results error:", memoryQueryError);
      setMemoryError("We couldn't load this game's results. Please try again.");
      setMemoryLoading(false);
      return;
    }

    const grouped = new Map<
      string,
      {
        question_id: string;
        question_text: string;
        question_order: number;
        results: Result[];
      }
    >();

    (data ?? []).forEach((row: {
      question_id: string;
      question_text: string;
      question_order: number;
      nominee_id: string;
      nominee_name: string;
      vote_count: number;
      percentage: number;
    }) => {
      if (!grouped.has(row.question_id)) {
        grouped.set(row.question_id, {
          question_id: row.question_id,
          question_text: row.question_text,
          question_order: row.question_order,
          results: [],
        });
      }

      grouped.get(row.question_id)!.results.push({
        nominee_id: row.nominee_id,
        nominee_name: row.nominee_name,
        vote_count: Number(row.vote_count),
        percentage: Number(row.percentage),
      });
    });

    const memories = Array.from(grouped.values()).sort(
      (a, b) => a.question_order - b.question_order,
    );

    setMemoryResults(memories);
    setMemoryIndex(0);
    setMemoryLoading(false);
  }, [roomId]);

  useEffect(() => {
    if (room?.status === "finished") {
      loadMemoryResults();
    }
  }, [room?.status, loadMemoryResults]);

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

  function handleEnterRecap() {
  if (recapTransition) return;

  setRecapTransition(true);

  window.setTimeout(() => {
    setShowRecap(true);
    setRecapTransition(false);
  }, 1100);
}

    // GAME HEADER
  const Header = ({ finished = false }: { finished?: boolean }) => (
    <header className="relative z-20 flex h-[72px] shrink-0 items-center justify-between border-b border-white/10 bg-[#100d1c] px-5 sm:px-8">
      <button
        onClick={() => navigate("/")}
        className="group flex items-center gap-2"
      >
        <span className="font-heading text-2xl font-black tracking-tight text-white">
          nomin8<span className="text-[#d7ff65]">.</span>
        </span>
      </button>

      <div className="flex min-w-0 items-center gap-3">
        <span className="hidden h-8 w-px bg-white/10 sm:block" />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-white">
            {room?.group_name}
          </p>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/35">
            {finished ? "Game complete" : "The voting room"}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2">
        <span
          className={`h-2 w-2 rounded-full ${
            finished ? "bg-[#d7ff65]" : "animate-pulse bg-[#d7ff65]"
          }`}
        />
        <span className="text-[10px] font-black uppercase tracking-[0.16em] text-white/70">
          {finished ? "Finished" : "Live"}
        </span>
      </div>
    </header>
  );

  if (loading) {
    return (
      <main className="grid min-h-[100svh] place-items-center bg-[#100d1c] text-white">
        <div className="text-center">
          <div className="mx-auto mb-5 h-10 w-10 animate-spin rounded-full border-[3px] border-white/10 border-t-[#d7ff65]" />
          <p className="text-sm font-semibold text-white/70">
            Getting the group together...
          </p>
        </div>
      </main>
    );
  }

  if (error && !room) {
    return (
      <main className="grid min-h-[100svh] place-items-center bg-[#100d1c] px-6 text-center text-white">
        <div>
          <p className="mb-3 text-xs font-black uppercase tracking-[0.25em] text-[#ff79c6]">
            Something went wrong
          </p>
          <h1 className="font-heading text-4xl font-black">
            Room unavailable.
          </h1>
          <p className="mt-3 text-sm text-white/50">{error}</p>
          <button
            onClick={() => navigate("/")}
            className="mt-7 rounded-full bg-[#d7ff65] px-7 py-3 font-bold text-[#100d1c] transition hover:scale-[1.03]"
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
      <main className="flex min-h-[100svh] flex-col overflow-hidden bg-[#100d1c] text-white">
        <Header finished />

        <section className="relative flex flex-1 items-center justify-center overflow-hidden px-6 py-12">
          <div className="pointer-events-none absolute -left-24 top-1/4 h-80 w-80 rounded-full bg-[#ff79c6]/10 blur-[100px]" />
          <div className="pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-[#8b5cf6]/15 blur-[120px]" />

          <div className="relative w-full w-full overflow-hidden rounded-[2rem] border border-white/10 bg-[#191528]">
            <div className="flex items-center justify-between border-b border-white/10 px-7 py-5">
              <span className="text-xs font-black uppercase tracking-[0.2em] text-white/40">
                Nomin8 · Room status
              </span>
              <span className="rounded-full bg-[#ff79c6]/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#ff79c6]">
                Expired
              </span>
            </div>

            <div className="relative px-7 py-12 sm:px-12 sm:py-16">
              <div className="pointer-events-none absolute right-8 top-8 rotate-12 text-[120px] font-black leading-none text-white/[0.025]">
                00
              </div>

              <p className="text-xs font-black uppercase tracking-[0.3em] text-[#ff79c6]">
                The clock ran out
              </p>
              <h1 className="mt-4 font-heading text-5xl font-black leading-[0.95] tracking-tight sm:text-7xl">
                This room
                <br />
                has closed<span className="text-[#ff79c6]">.</span>
              </h1>
              <p className="mt-6 w-full text-sm leading-7 text-white/50">
                This room expired after 30 minutes of inactivity. The game is no
                longer available, but you can always start another one.
              </p>

              <button
                onClick={() => navigate("/")}
                className="mt-9 rounded-full bg-[#d7ff65] px-8 py-4 text-sm font-black text-[#100d1c] transition hover:scale-[1.03]"
              >
                Back home <span className="ml-3">→</span>
              </button>
            </div>
          </div>
        </section>
      </main>
    );
  }

  // POST-GAME COMPLETION AND PERSONAL RESULTS RECAP
  if (room.status === "finished") {
    const currentMemory = memoryResults[memoryIndex];
    const highestVotes = currentMemory?.results[0]?.vote_count ?? 0;
    const topPicks =
      highestVotes > 0
        ? currentMemory.results.filter((result) => result.vote_count === highestVotes)
        : [];

    if (!showRecap) {
      return (
        <main className="relative flex min-h-[100svh] flex-col overflow-hidden bg-[#100d1c] text-white">
          <Header finished />
          <section className="relative flex flex-1 items-center justify-center overflow-hidden px-5 py-12 sm:px-8">
            <div className="pointer-events-none absolute -left-32 top-1/4 h-96 w-96 rounded-full bg-[#8b5cf6]/15 blur-[130px]" />
            <div className="pointer-events-none absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-[#d7ff65]/[0.08] blur-[130px]" />
<div className="n8-enter relative w-full overflow-hidden rounded-[2rem] border border-white/10 bg-[#191528] p-7 shadow-2xl shadow-black/20 sm:p-12">
              <div className="n8-float pointer-events-none absolute -right-8 -top-12 select-none font-heading text-[190px] font-black leading-none text-white/[0.025] sm:text-[260px]">8</div>
              <div className="relative">
                <span className="n8-pop inline-flex rounded-full border border-[#d7ff65]/20 bg-[#d7ff65]/10 px-3 py-2 text-[9px] font-black uppercase tracking-[0.22em] text-[#d7ff65]">Game completed</span>
                <p className="mt-9 text-[10px] font-black uppercase tracking-[0.3em] text-[#b69aff]">{room.group_name}</p>
                <h1 className="mt-3 font-heading text-5xl font-black leading-[0.95] tracking-tight sm:text-7xl">And that's<br />a wrap<span className="text-[#d7ff65]">.</span></h1>
                <p className="mt-5 text-sm leading-7 text-white/55 sm:text-base">You lot are something else. Every question answered. Every opinion exposed. What a group.</p>
                <div className="mt-9 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.035] p-4 sm:p-5">
                    <p className="font-heading text-3xl font-black tabular-nums text-white sm:text-4xl">{questions.length}</p>
                    <p className="mt-1 text-[9px] font-black uppercase tracking-[0.16em] text-white/40">Questions answered</p>
                  </div>
                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.035] p-4 sm:p-5">
                    <p className="font-heading text-3xl font-black tabular-nums text-white sm:text-4xl">{participants.length}</p>
                    <p className="mt-1 text-[9px] font-black uppercase tracking-[0.16em] text-white/40">People involved</p>
                  </div>
                </div>
                <button
  type="button"
  onClick={handleEnterRecap}
  disabled={recapTransition}
  className="mt-8 flex w-full items-center justify-center gap-3 rounded-full bg-[#d7ff65] px-7 py-4 text-sm font-black text-[#100d1c] transition hover:scale-[1.02] active:scale-[0.98] disabled:pointer-events-none"
>
  {recapTransition ? "Opening the receipts..." : "Relive the chaos"}
  <span aria-hidden="true">→</span>
</button>
                <p className="mt-3 text-center text-[10px] text-white/30">Your results are waiting.</p>
              </div>
            </div>
          </section>
        </main>
      );
    }

    return (
      <main className="relative flex min-h-[100svh] flex-col overflow-x-clip bg-[#100d1c] text-white">
        <Header finished />{recapTransition && (
  <div
    className="pointer-events-none fixed inset-0 z-[100] grid place-items-center overflow-hidden bg-[#100d1c]"
    aria-live="polite"
  >
    <div className="n8-curtain absolute inset-0 bg-[#d7ff65]" />

    <div className="n8-flash absolute inset-0 bg-white" />

    <div className="relative z-10 text-center">
      <p className="n8-title-reveal font-heading text-5xl font-black tracking-tight text-[#100d1c] sm:text-7xl">
        THE RECEIPTS<span className="text-white">.</span>
      </p>
      <p className="mt-4 text-[10px] font-black uppercase tracking-[0.4em] text-[#100d1c]/60">
        Time to face the truth
      </p>
    </div>
  </div>
)}

        <section className="relative flex flex-1 flex-col">
          <div className="pointer-events-none absolute -right-40 -top-40 h-[500px] w-[500px] rounded-full bg-[#8b5cf6]/10 blur-[130px]" />
          <div className="pointer-events-none absolute -bottom-48 -left-40 h-[500px] w-[500px] rounded-full bg-[#d7ff65]/[0.06] blur-[130px]" />
          <div className="relative flex items-center justify-between gap-4 px-5 pb-5 pt-7 sm:px-9 sm:pt-9">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#d7ff65]">Nomin8 memories</p>
              <h1 className="mt-2 font-heading text-3xl font-black tracking-tight sm:text-5xl">The receipts<span className="text-[#d7ff65]">.</span></h1>
            </div>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[10px] font-black uppercase tracking-wider text-white/55">{memoryResults.length ? `${memoryIndex + 1} / ${memoryResults.length}` : "Recap"}</span>
          </div>

          {memoryLoading ? (
            <div className="relative grid flex-1 place-items-center text-sm text-white/50">Gathering the receipts...</div>
          ) : memoryError ? (
            <div className="relative grid flex-1 place-items-center px-6 text-center">
              <div>
                <p className="text-sm text-[#ff79c6]">{memoryError}</p>
                <button type="button" onClick={loadMemoryResults} className="mt-4 text-sm font-bold text-[#d7ff65] underline underline-offset-4">Try again</button>
              </div>
            </div>
          ) : currentMemory ? (
<div key={currentMemory.question_id} className="n8-enter relative mx-auto flex w-full flex-1 flex-col px-5 pb-7 sm:px-9">
                <div className="grid flex-1 gap-5 lg:grid-cols-[0.85fr_1.15fr]">
                <section className="flex flex-col justify-between rounded-[2rem] border border-white/10 bg-[#1b172b] p-6 sm:p-9">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.25em] text-[#b69aff]">Question {String(currentMemory.question_order).padStart(2, "0")}</p>
                    <h2 className="mt-7 font-heading text-3xl font-black leading-tight sm:text-4xl">{currentMemory.question_text}</h2>
                  </div>
                  <p className="mt-8 border-t border-white/10 pt-5 text-xs text-white/35">{currentMemory.results.reduce((sum, item) => sum + item.vote_count, 0)} votes cast by the group</p>
                </section>

                <section className="flex flex-col rounded-[2rem] border border-white/10 bg-[#191528] p-5 sm:p-7">
                  <div className="mb-5">
                    <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#d7ff65]">The group has spoken</p>
                    {topPicks.length > 0 ? (
                      <>
                        <h2 className="mt-2 break-words font-heading text-4xl font-black leading-tight sm:text-5xl">{topPicks.map((item) => item.nominee_name).join(" & ")}<span className="text-[#d7ff65]">.</span></h2>
                        <p className="mt-2 text-xs text-white/45">{topPicks.length > 1 ? "It's a tie. The group couldn't choose." : "Apparently, the group has thoughts."}</p>
                      </>
                    ) : <h2 className="mt-2 font-heading text-3xl font-black">No votes this round.</h2>}
                  </div>

<div className="n8-stagger grid gap-3 sm:grid-cols-2">                    {currentMemory.results.map((result) => {
                      const isTop = result.vote_count > 0 && result.vote_count === highestVotes;
                      return (
                        <div key={result.nominee_id} className={`rounded-2xl border p-4 ${isTop ? "border-[#d7ff65]/30 bg-[#d7ff65]/[0.07]" : "border-white/[0.07] bg-white/[0.025]"}`}>
                          <div className="flex items-center justify-between gap-3">
                            <p className="min-w-0 truncate text-sm font-bold">{result.nominee_name}</p>
                            <p className="shrink-0 font-heading text-xl font-black tabular-nums">{result.vote_count}</p>
                          </div>
                          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
<div
  className={`n8-bar h-full rounded-full ${isTop ? "bg-[#d7ff65]" : "bg-[#8b5cf6]"}`}
  style={{ width: `${result.percentage}%` }}
/>
                          </div>
                          <p className="mt-2 text-[9px] font-bold uppercase tracking-wider text-white/35">{result.percentage}% of votes</p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>

              <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-5">
                <button type="button" onClick={() => setMemoryIndex((index) => Math.max(0, index - 1))} disabled={memoryIndex === 0} className="rounded-full border border-white/15 bg-white/[0.04] px-5 py-3 text-xs font-bold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-25">← Previous</button>
                <span className="text-[9px] font-black uppercase tracking-[0.18em] text-white/30">{room.group_name}</span>
                {memoryIndex < memoryResults.length - 1 ? (
                  <button type="button" onClick={() => setMemoryIndex((index) => Math.min(memoryResults.length - 1, index + 1))} className="rounded-full bg-[#d7ff65] px-5 py-3 text-xs font-black text-[#100d1c] transition hover:scale-[1.02]">Next memory →</button>
                ) : (
                  <button type="button" onClick={() => navigate("/")} className="rounded-full bg-[#d7ff65] px-5 py-3 text-xs font-black text-[#100d1c] transition hover:scale-[1.02]">Finish recap →</button>
                )}
              </div>
            </div>
          ) : (
            <div className="relative grid flex-1 place-items-center text-sm text-white/45">No results are available for this game yet.</div>
          )}
        </section>
      </main>
    );
  }

  if (!question) return null;

  // ACTIVE GAME
  return (
    <main className="relative flex min-h-[100svh] flex-col overflow-x-clip bg-[#100d1c] text-white">
      <div className="pointer-events-none absolute -right-40 -top-48 h-[550px] w-[550px] rounded-full bg-[#8b5cf6]/10 blur-[140px]" />
      <div className="pointer-events-none absolute -bottom-48 -left-40 h-[500px] w-[500px] rounded-full bg-[#d7ff65]/[0.045] blur-[140px]" />

      <Header />

      {/* ROUND STRIP */}
      <div className="relative z-10 flex shrink-0 items-center justify-between gap-4 border-b border-white/[0.07] px-5 py-3 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="font-heading text-sm font-black text-[#d7ff65]">
            {String(question.question_order).padStart(2, "0")}
            <span className="mx-1 text-white/25">/</span>
            <span className="text-white/45">
              {String(questions.length).padStart(2, "0")}
            </span>
          </span>
          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10 sm:w-36">
            <div
              className="h-full rounded-full bg-[#d7ff65] transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="hidden text-[10px] font-bold uppercase tracking-widest text-white/35 sm:block">
            Round progress
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-white/50">
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
          >
            <circle cx="9" cy="8" r="3" />
            <path d="M3 20V18C3 15.8 4.8 14 7 14H11C13.2 14 15 15.8 15 18V20" />
            <path d="M16 5.2C17.7 5.8 19 7.1 19 9C19 10.9 17.7 12.2 16 12.8M18 14.5C19.8 15.2 21 16.8 21 19V20" />
          </svg>
          {participants.length} players
        </div>
      </div>

      {/* MAIN STAGE */}
      <div className="relative z-10 grid flex-1 grid-cols-1 items-stretch gap-4 p-4 sm:gap-5 sm:p-6 lg:grid-cols-[minmax(280px,0.78fr)_minmax(0,1.5fr)] lg:gap-6 lg:p-7 xl:gap-8 xl:p-9">
        {/* QUESTION STAGE */}
        <section className="n8-enter relative flex min-h-[260px] flex-col justify-between overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#1b172b] p-5 sm:p-7 lg:rounded-[2rem] lg:p-8 xl:p-10">
          <div className="pointer-events-none absolute -right-12 -top-10 rotate-12 select-none font-heading text-[180px] font-black leading-none text-white/[0.025] sm:text-[230px] lg:bottom-0 lg:right-0 lg:top-auto lg:text-[280px]">
            ?
          </div>

          <div className="relative flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.28em] text-[#d7ff65]">
                The question
              </p>
              <p className="mt-1 text-xs font-medium text-white/35">
                Round {question.question_order}
              </p>
            </div>

            <div className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04]">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 text-[#d7ff65]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <path
                  d="M9.5 9C9.5 7.6 10.6 6.5 12 6.5C13.4 6.5 14.5 7.6 14.5 9C14.5 10.5 12 11 12 13"
                  strokeLinecap="round"
                />
                <circle cx="12" cy="17" r=".8" fill="currentColor" />
                <circle cx="12" cy="12" r="9" />
              </svg>
            </div>
          </div>

          <div className="relative py-5 lg:py-10">
            <div className="mb-4 h-1 w-12 rounded-full bg-[#d7ff65]" />
            <h1 className="font-heading text-2xl font-black leading-[1.12] tracking-tight sm:text-3xl md:text-4xl lg:text-4xl xl:text-5xl">
              {question.question_text}
            </h1>
          </div>

          <div className="relative flex flex-wrap items-end justify-between gap-4 border-t border-white/10 pt-5">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/35">
                Votes in
              </p>
              <p className="mt-1 font-heading text-3xl font-black tabular-nums sm:text-4xl">
                {voteCount}
                <span className="ml-1 text-lg text-white/30">
                  / {participants.length}
                </span>
              </p>
            </div>

            <div className="flex items-center">
              <div className="flex -space-x-2">
                {participants.slice(0, 6).map((participant, index) => (
                  <span
                    key={participant.id}
                    title={participant.display_name}
                    className={`grid h-8 w-8 place-items-center rounded-full border-[3px] border-[#1b172b] text-[10px] font-black text-[#100d1c] ${
                      [
                        "bg-[#d7ff65]",
                        "bg-[#ff79c6]",
                        "bg-[#75a7ff]",
                        "bg-[#ffad70]",
                        "bg-[#b69aff]",
                        "bg-[#8be0c3]",
                      ][index % 6]
                    }`}
                  >
                    {participant.display_name.charAt(0).toUpperCase()}
                  </span>
                ))}
              </div>
              {participants.length > 6 && (
                <span className="ml-2 text-[10px] font-bold text-white/40">
                  +{participants.length - 6}
                </span>
              )}
            </div>
          </div>

          <div className="relative mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[#d7ff65] transition-all duration-700"
              style={{ width: `${progressWidth}%` }}
            />
          </div>
        </section>

        {/* VOTING / RESULTS ARENA */}
        <section className={`flex min-h-[440px] flex-col ${allVoted ? "rounded-[1.75rem] border border-white/10 bg-[#191528] lg:rounded-[2rem]" : ""}`}>
          {!allVoted ? (
            <div className="relative flex min-h-[440px] flex-1 flex-col overflow-hidden rounded-[1.75rem] bg-[#171222] lg:rounded-[2rem]">
              <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-32 h-80 w-80 rounded-full bg-[#8b5cf6]/10 blur-[100px]" />
              <div className="relative flex shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-5 sm:px-7 sm:pb-5 sm:pt-7 lg:px-10">
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#b69aff]">The group decides</p>
                  <h2 className="mt-1 font-heading text-2xl font-black tracking-tight text-white sm:text-3xl lg:text-4xl">
                    {submitted ? "The suspense is real." : "Who are you picking?"}
                  </h2>
                  <p className="mt-2 text-xs text-white/45 sm:text-sm" role="status">
                    {submitted ? "Vote locked. Waiting on the group…" : submitting ? "Locking in your choice…" : "One tap. One vote."}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10px] font-bold text-white/50 sm:text-xs">{participants.length} players</span>
              </div>

              <div className="relative flex-1 px-4 pb-5 pt-2 sm:px-7 sm:pb-8 lg:px-10">
                <div className={`n8-stagger grid grid-cols-2 content-start gap-2.5 sm:gap-4 ${participants.length <= 4 ? "sm:grid-cols-2 lg:grid-cols-4" : participants.length <= 9 ? "sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" : "sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"}`}>
                  {participants.map((participant, index) => {
                    const isSelected = selectedId === participant.id;
                    const isMe = participant.user_id === currentUserId;
                    const locked = submitted || submitting;
                    const colors = [
                      { ink: "text-[#b69aff]", avatar: "bg-[#ae92ff]", surface: "bg-[#30234d]/70", edge: "border-[#ae92ff]/25" },
                      { ink: "text-[#f78bc8]", avatar: "bg-[#f78bc8]", surface: "bg-[#402338]/70", edge: "border-[#f78bc8]/25" },
                      { ink: "text-[#75a7ff]", avatar: "bg-[#75a7ff]", surface: "bg-[#223452]/70", edge: "border-[#75a7ff]/25" },
                      { ink: "text-[#ffad70]", avatar: "bg-[#ffad70]", surface: "bg-[#422c25]/70", edge: "border-[#ffad70]/25" },
                      { ink: "text-[#8be0c3]", avatar: "bg-[#8be0c3]", surface: "bg-[#203d39]/70", edge: "border-[#8be0c3]/25" },
                      { ink: "text-[#d7ff65]", avatar: "bg-[#d7ff65]", surface: "bg-[#343b20]/70", edge: "border-[#d7ff65]/25" },
                    ];
                    const c = colors[index % colors.length];
                    return (
                      <button key={participant.id} type="button" disabled={locked} aria-pressed={isSelected} onClick={() => handleVote(participant.id)}
                        className={`group relative flex min-h-[118px] min-w-0 flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border px-2 py-4 text-center transition-all duration-300 ease-out motion-reduce:transition-none motion-reduce:transform-none sm:min-h-[155px] sm:gap-3 sm:rounded-[1.5rem] sm:px-4 sm:py-5 ${isSelected ? "scale-[1.02] border-[#d7ff65] bg-[#343b20] ring-2 ring-[#d7ff65]/40" : `${c.surface} ${c.edge}`} ${locked ? "cursor-default" : "cursor-pointer hover:-translate-y-1 hover:scale-[1.02] hover:rotate-[-1deg] hover:border-white/50 hover:brightness-125 active:scale-95 motion-reduce:hover:translate-y-0 motion-reduce:hover:rotate-0"} ${locked && !isSelected ? "opacity-45" : ""} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d7ff65]`}>
                        <span className={`absolute left-2 top-2 text-[10px] font-black sm:left-4 sm:top-4 ${isSelected ? "text-[#d7ff65]" : c.ink}`}>{String(index + 1).padStart(2, "0")}</span>
                        {isSelected && <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-[#d7ff65] text-[#171222] sm:right-4 sm:top-4"><svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m4 10 4 4 8-8"/></svg></span>}
                        <span className="relative mt-2 grid h-14 w-14 shrink-0 place-items-center sm:h-20 sm:w-20">
                          <span aria-hidden="true" className={`absolute inset-0 rounded-full border border-dashed opacity-40 ${isSelected ? "border-[#d7ff65]" : c.edge}`} />
                          <span aria-hidden="true" className={`absolute h-10 w-10 rounded-full sm:h-14 sm:w-14 ${isSelected ? "bg-[#d7ff65]" : c.avatar}`} />
                          <span className="relative text-xl font-black text-[#171222] transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none sm:text-3xl">{participant.display_name.trim().charAt(0).toUpperCase() || "?"}</span>
                        </span>
                        <span className="w-full min-w-0 break-words text-sm font-black leading-tight text-white sm:text-base">{participant.display_name}</span>
                        {isMe && <span className="text-[9px] font-bold uppercase tracking-widest text-white/45">You</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-3 sm:px-7 lg:px-10">
                <p className="text-[11px] text-white/40 sm:text-xs">{submitted ? "Your vote is locked until the next round." : "Votes stay private until everyone has voted."}</p>
                <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#d7ff65]"><span className={`h-1.5 w-1.5 rounded-full bg-[#d7ff65] ${submitted && !allVoted ? "animate-pulse motion-reduce:animate-none" : ""}`}/>{submitted ? "Waiting on the group" : "Live voting"}</span>
              </div>
            </div>
          ) : (
            <>
              <div className="flex shrink-0 items-center justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-7 sm:py-5">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.24em] text-[#d7ff65]">
                    The votes are in
                  </p>
                  <h2 className="mt-1 font-heading text-xl font-black sm:text-2xl">
                    Here's what happened.
                  </h2>
                </div>

                <div className="rounded-full bg-[#d7ff65]/10 px-3 py-2 text-[9px] font-black uppercase tracking-wider text-[#d7ff65]">
                  Round revealed
                </div>
              </div>

              <div className="p-4 sm:p-6">
                {results.length === 0 ? (
                  <div className="grid h-full min-h-32 place-items-center text-sm text-white/45">
                    Gathering the results...
                  </div>
                ) : (
                  <div className="n8-stagger grid content-start gap-3 sm:grid-cols-2">
                    {results.map((result, index) => {
                      const isWinner =
                        result.vote_count > 0 &&
                        result.vote_count === results[0]?.vote_count;

                      return (
                        <div
                          key={result.nominee_id}
                          className={`relative overflow-hidden rounded-2xl border p-4 sm:p-5 ${
                            isWinner
                              ? "border-[#d7ff65]/30 bg-[#d7ff65]/[0.07]"
                              : "border-white/[0.08] bg-white/[0.025]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl font-heading text-sm font-black ${
                                  isWinner
                                    ? "bg-[#d7ff65] text-[#100d1c]"
                                    : "bg-white/[0.07] text-white/50"
                                }`}
                              >
                                {isWinner ? "★" : String(index + 1)}
                              </span>

                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold">
                                  {result.nominee_name}
                                </p>
                                <p className="mt-1 text-[10px] text-white/40">
                                  {result.vote_count}{" "}
                                  {result.vote_count === 1 ? "vote" : "votes"}
                                </p>
                              </div>
                            </div>

                            <p className="font-heading text-2xl font-black tabular-nums">
                              {result.percentage}%
                            </p>
                          </div>

                          <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
                            <div
                              className={`h-full rounded-full transition-all duration-700 ${
                                isWinner ? "bg-[#d7ff65]" : "bg-[#8b5cf6]"
                              }`}
                              style={{ width: `${result.percentage}%` }}
                            />
                          </div>

                          {isWinner && (
                            <p className="mt-3 text-[9px] font-black uppercase tracking-[0.2em] text-[#d7ff65]">
                              Top nominee
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex shrink-0 flex-col gap-4 border-t border-white/10 bg-[#151222] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
                <div>
                  <p className="text-sm font-bold">
                    {isAdmin
                      ? question.question_order === questions.length
                        ? "That's the final round."
                        : "Ready for another one?"
                      : "Waiting for the host."}
                  </p>
                  <p className="mt-1 text-[10px] text-white/40">
                    {isAdmin
                      ? "Move the whole group forward when you're ready."
                      : "The next round starts when the host advances."}
                  </p>
                </div>

                {isAdmin ? (
                  <button
                    onClick={handleAdvance}
                    disabled={advancing || results.length === 0}
                    className="shrink-0 rounded-full bg-[#d7ff65] px-7 py-3.5 text-xs font-black text-[#100d1c] transition hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {advancing
                      ? "Moving everyone..."
                      : question.question_order === questions.length
                        ? "Finish game"
                        : "Next round"}
                    {!advancing && <span className="ml-3">→</span>}
                  </button>
                ) : (
                  <span className="shrink-0 rounded-full border border-white/10 px-5 py-3 text-[9px] font-black uppercase tracking-widest text-white/35">
                    Host controls next round
                  </span>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {error && (
        <div
          role="alert"
          className="relative z-20 flex shrink-0 items-center justify-between gap-3 border-t border-[#ff79c6]/20 bg-[#ff79c6]/10 px-5 py-3 text-xs text-[#ff9bd5] sm:px-8"
        >
          <span>{error}</span>
          <button
            onClick={() => setError("")}
            className="font-black text-white/60 hover:text-white"
            aria-label="Dismiss error"
          >
            ✕
          </button>
        </div>
      )}
    </main>
  );
}

export default Game;
