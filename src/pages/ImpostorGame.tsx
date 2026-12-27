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
};

type Round = {
  round_id: string;
  round_number: number;
  phase: "clues" | "discussion" | "voting" | "guessing" | "revealed";
};

type RoundState = {
  phase: Round["phase"];
  total_players: number;
  clue_count: number;
  vote_count: number;
  my_clue_submitted: boolean;
  my_vote_submitted: boolean;
  is_impostor: boolean;
};

type Secret = {
  is_impostor: boolean;
  secret_word: string;
  current_phase: string;
};

type Clue = {
  participant_id: string;
  display_name: string;
  clue_text: string;
  submitted_at: string;
};

type VoteTotal = {
  participant: string;
  votes: number;
};

type Results = {
  group_word: string;
  impostor_word: string;
  impostor_name: string;
  impostor_guess: string | null;
  impostor_won: boolean;
  vote_totals: VoteTotal[];
};

function firstRow<T>(data: T | T[] | null): T | null {
  if (Array.isArray(data)) return data[0] ?? null;
  return data;
}

function ImpostorGame() {
  const { roomId } = useParams();
  const navigate = useNavigate();

  const [room, setRoom] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [currentParticipantId, setCurrentParticipantId] = useState("");

  const [round, setRound] = useState<Round | null>(null);
  const [roundState, setRoundState] = useState<RoundState | null>(null);
  const [secret, setSecret] = useState<Secret | null>(null);
  const [clues, setClues] = useState<Clue[]>([]);
  const [results, setResults] = useState<Results | null>(null);

  const [clueInput, setClueInput] = useState("");
  const [guessInput, setGuessInput] = useState("");
  const [selectedVote, setSelectedVote] = useState("");

  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [adminActionLoading, setAdminActionLoading] = useState(false);
  const [error, setError] = useState("");

  const currentParticipant = participants.find(
    (participant) => participant.id === currentParticipantId,
  );

  const isAdmin = currentParticipant?.role === "admin";

  const phase = roundState?.phase ?? round?.phase;

  const refreshGame = useCallback(async () => {
    if (!roomId) return;

    const { data: roomData, error: roomError } = await supabase
      .from("rooms")
      .select("id, group_name, status")
      .eq("id", roomId)
      .single();

    if (roomError || !roomData) {
      setError("We couldn't find this room.");
      return;
    }

    setRoom(roomData);

    const { data: participantData, error: participantError } = await supabase
      .from("participants")
      .select("id, user_id, display_name, role")
      .eq("room_id", roomId)
      .order("joined_at", { ascending: true });

    if (participantError) {
      setError("Couldn't load the players.");
      return;
    }

    setParticipants(participantData ?? []);

    const { data: activeRound, error: activeRoundError } = await supabase.rpc(
      "get_active_impostor_round",
      {
        p_room_id: roomId,
      },
    );

    if (activeRoundError) {
      console.error("Active round error:", activeRoundError);
      setError(activeRoundError.message);
      return;
    }

    if (!activeRound) {
      setRound(null);
      setRoundState(null);
      setSecret(null);
      setClues([]);
      setResults(null);
      return;
    }

    const active = activeRound as Round;
    setRound(active);

    const { data: stateData, error: stateError } = await supabase.rpc(
      "get_impostor_round_state",
      { p_round_id: active.round_id },
    );

    if (stateError) {
      console.error("Round state error:", stateError);
      return;
    }

    const state = firstRow(stateData as RoundState | RoundState[] | null);

    if (state) {
      setRoundState(state);
    }

    const currentPhase = state?.phase ?? active.phase;
    const { data: secretData, error: secretError } = await supabase.rpc(
      "get_my_impostor_secret",
      { p_round_id: active.round_id },
    );

    if (!secretError && secretData) {
      setSecret(firstRow(secretData as Secret | Secret[]));
    }

    if (currentPhase !== "clues") {
      const { data: clueData, error: clueError } = await supabase.rpc(
        "get_impostor_clues_safe",
        { p_round_id: active.round_id },
      );

      if (!clueError) {
        setClues((clueData ?? []) as Clue[]);
      }
    }

    if (currentPhase === "revealed") {
      const { data: resultData, error: resultError } = await supabase.rpc(
        "get_impostor_results",
        { p_round_id: active.round_id },
      );

      if (!resultError) {
        setResults(firstRow(resultData as Results | Results[] | null));
      }
    } else {
      setResults(null);
    }
  }, [roomId]);

  // Initial room and player loading.
  useEffect(() => {
    let active = true;

    async function initialise() {
      setLoading(true);
      setError("");

      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user) {
        if (active) {
          setError("Please reconnect to your room.");
          setLoading(false);
        }
        return;
      }

      if (!active) return;

      setCurrentUserId(userData.user.id);

      const { data: participant } = await supabase
        .from("participants")
        .select("id")
        .eq("room_id", roomId)
        .eq("user_id", userData.user.id)
        .single();

      if (participant && active) {
        setCurrentParticipantId(participant.id);
      }

      if (active) {
        await refreshGame();
        setLoading(false);
      }
    }

    if (roomId) initialise();

    return () => {
      active = false;
    };
  }, [roomId, refreshGame]);

  // Poll the safe game state so everyone stays synchronised.
  useEffect(() => {
    if (!roomId || loading || !currentUserId) return;

    const interval = window.setInterval(() => {
      refreshGame();
    }, 2500);

    return () => window.clearInterval(interval);
  }, [roomId, loading, currentUserId, refreshGame]);

  async function startRound() {
    if (!roomId || starting) return;

    setStarting(true);
    setError("");

    const { error: startError } = await supabase.rpc(
      "create_impostor_round_from_bank",
      { p_room_id: roomId },
    );

    if (startError) {
      setError(startError.message);
      setStarting(false);
      return;
    }

    await refreshGame();
    setStarting(false);
  }

  async function submitClue() {
    if (!round || !clueInput.trim() || submitting) return;

    setSubmitting(true);
    setError("");

    const { error: clueError } = await supabase.rpc("submit_impostor_clue", {
      p_round_id: round.round_id,
      p_clue: clueInput.trim(),
    });

    if (clueError) {
      setError(clueError.message);
    } else {
      setClueInput("");
      await refreshGame();
    }

    setSubmitting(false);
  }

  async function adminPhaseAction(
    functionName: "start_impostor_discussion" | "start_impostor_voting",
  ) {
    if (!round || !isAdmin || adminActionLoading) return;

    setAdminActionLoading(true);
    setError("");

    const { error: actionError } = await supabase.rpc(functionName, {
      p_round_id: round.round_id,
    });

    if (actionError) {
      setError(actionError.message);
    } else {
      await refreshGame();
    }

    setAdminActionLoading(false);
  }

  async function castVote() {
    if (!round || !selectedVote || submitting) return;

    setSubmitting(true);
    setError("");

    const { error: voteError } = await supabase.rpc("cast_impostor_vote", {
      p_round_id: round.round_id,
      p_accused_id: selectedVote,
    });

    if (voteError) {
      setError(voteError.message);
    } else {
      setSelectedVote("");
      await refreshGame();
    }

    setSubmitting(false);
  }

  async function submitGuess() {
    if (!round || !guessInput.trim() || submitting) return;

    setSubmitting(true);
    setError("");

    const { error: guessError } = await supabase.rpc("submit_impostor_guess", {
      p_round_id: round.round_id,
      p_guess: guessInput.trim(),
    });

    if (guessError) {
      setError(guessError.message);
    } else {
      setGuessInput("");
      await refreshGame();
    }

    setSubmitting(false);
  }

  const clueProgress = roundState
    ? (roundState.clue_count / roundState.total_players) * 100
    : 0;

  const voteProgress = roundState
    ? (roundState.vote_count / roundState.total_players) * 100
    : 0;

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-bg text-text">
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-2xl border-2 border-primary border-t-transparent" />
          <p className="font-heading text-sm font-semibold">
            Getting the group together...
          </p>
          <p className="mt-2 text-xs text-text-subtle">
            Someone is definitely hiding something.
          </p>
        </div>
      </main>
    );
  }

  if (!room) {
    return (
      <main className="grid min-h-screen place-items-center bg-bg px-6 text-center text-text">
        <div>
          <p className="text-5xl">🫠</p>
          <h1 className="mt-4 font-heading text-3xl font-bold">
            Room not found.
          </h1>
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

  if (room.status === "expired" || room.status === "closed") {
    return (
      <main className="grid min-h-screen place-items-center bg-bg px-6 text-center text-text">
        <section className="w-full rounded-3xl border border-border bg-surface p-8">
          <p className="text-5xl">⌛</p>
          <h1 className="mt-5 font-heading text-3xl font-bold">
            This room is no longer available.
          </h1>
          <p className="mt-3 text-sm text-text-muted">
            The game has ended or the room has expired.
          </p>
          <button
            onClick={() => navigate("/")}
            className="mt-7 rounded-xl bg-primary px-6 py-3 font-bold text-white"
          >
            Back home
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-bg text-text">
      <div className="pointer-events-none absolute -top-40 right-0 h-96 w-96 rounded-full bg-primary/15 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 left-0 h-96 w-96 rounded-full bg-accent/10 blur-[120px]" />

      <header className="relative z-10 flex items-center justify-between border-b border-border px-5 py-4 sm:px-8 lg:px-12">
        <div>
          <button
            onClick={() => navigate("/")}
            className="font-heading text-2xl font-bold tracking-tight"
          >
            nomin8<span className="text-primary">.</span>
          </button>
          <p className="mt-1 text-xs text-text-muted">
            The group chat: {room.group_name}
          </p>
        </div>

        <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-2 text-[10px] font-black tracking-widest text-primary">
          THE IMPOSTOR
        </span>
      </header>

      <div className="relative z-10 mx-auto w-full px-5 py-8 sm:px-8 lg:px-12 xl:px-16">
        <section className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-black tracking-[0.3em] text-accent">
              TRUST NOBODY
            </p>
            <h1 className="mt-2 font-heading text-4xl font-bold sm:text-5xl">
              Someone's lying<span className="text-primary">.</span>
            </h1>
            <p className="mt-2 text-sm text-text-muted">
              One player has a different word. Find them.
            </p>
          </div>

          {round && (
            <span className="rounded-full border border-border bg-surface px-4 py-2 text-xs font-semibold text-text-muted">
              ROUND {String(round.round_number).padStart(2, "0")}
            </span>
          )}
        </section>

        {/* PLAYER LIST */}
        <section className="mb-6 rounded-3xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold tracking-[0.25em] text-text-subtle">
                THE SUSPECTS
              </p>
              <h2 className="mt-1 font-heading text-xl font-bold">
                {participants.length} players in the room
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {participants.map((participant) => (
                <span
                  key={participant.id}
                  title={participant.display_name}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border font-heading text-sm font-bold ${
                    participant.id === currentParticipantId
                      ? "border-accent/50 bg-accent/15 text-accent"
                      : "border-border bg-surface-hover text-text-muted"
                  }`}
                >
                  {participant.display_name.charAt(0).toUpperCase()}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* NO ROUND YET */}
        {!round && (
          <section className="rounded-3xl border border-border bg-surface p-7 text-center sm:p-12">
            <div className="text-6xl">🕵️</div>
            <p className="mt-5 text-[10px] font-black tracking-[0.25em] text-primary">
              THE GAME IS READY
            </p>
            <h2 className="mt-3 font-heading text-3xl font-bold sm:text-4xl">
              Who's the impostor?
            </h2>
            <p className="mx-auto mt-3 text-sm leading-relaxed text-text-muted">
              Everyone will receive a secret word. One player gets a different
              but related word. Give clues, pay attention, and find the liar.
            </p>

            {isAdmin ? (
              <button
                onClick={startRound}
                disabled={starting || participants.length < 3}
                className="mt-8 rounded-xl bg-primary px-8 py-4 font-bold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                {starting ? "Setting things up..." : "Start the round ↗"}
              </button>
            ) : (
              <p className="mt-8 rounded-xl border border-border bg-bg px-5 py-4 text-sm text-text-muted">
                Waiting for the admin to start the round...
              </p>
            )}

            {participants.length < 3 && (
              <p className="mt-3 text-xs text-text-subtle">
                At least 3 players are needed.
              </p>
            )}
          </section>
        )}

        {/* ACTIVE ROUND */}
        {round && roundState && (
          <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <section className="rounded-3xl border border-border bg-surface p-6 sm:p-8">
              {/* SECRET WORD */}
              <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5 sm:p-7">
                <p className="text-[10px] font-black tracking-[0.25em] text-primary">
                  YOUR SECRET WORD
                </p>

                {secret ? (
                  <>
                    <h2 className="mt-4 font-heading text-4xl font-bold sm:text-5xl">
                      {secret.secret_word}
                    </h2>
                    <p className="mt-3 text-xs leading-relaxed text-text-muted">
                      {secret.is_impostor
                        ? "You have a different word. Blend in. Do not give yourself away."
                        : "You have the group's word. Give a clue without making it too obvious."}
                    </p>
                  </>
                ) : (
                  <p className="mt-4 text-sm text-text-muted">
                    Your secret word is loading...
                  </p>
                )}
              </div>

              {/* CLUES PHASE */}
              {phase === "clues" && (
                <div className="mt-8">
                  <p className="text-[10px] font-black tracking-[0.25em] text-accent">
                    PHASE 01 · CLUES
                  </p>
                  <h2 className="mt-2 font-heading text-2xl font-bold sm:text-3xl">
                    Give us a clue.
                  </h2>
                  <p className="mt-2 text-sm text-text-muted">
                    Describe your word without saying it. Keep it short and
                    convincing.
                  </p>

                  {!roundState.my_clue_submitted ? (
                    <div className="mt-6 space-y-3">
                      <textarea
                        value={clueInput}
                        onChange={(event) => setClueInput(event.target.value)}
                        maxLength={120}
                        rows={3}
                        placeholder="Your clue..."
                        className="w-full resize-none rounded-2xl border border-border bg-bg p-4 text-sm outline-none transition placeholder:text-text-subtle focus:border-primary"
                      />
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-text-subtle">
                          {clueInput.length}/120
                        </span>
                        <button
                          onClick={submitClue}
                          disabled={!clueInput.trim() || submitting}
                          className="rounded-xl bg-primary px-6 py-3 font-bold text-white transition hover:bg-primary-hover disabled:opacity-40"
                        >
                          {submitting ? "Submitting..." : "Submit clue ↗"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-6 rounded-2xl border border-success/30 bg-success/5 p-5">
                      <p className="font-bold text-success">
                        ✓ Your clue is locked in.
                      </p>
                      <p className="mt-1 text-xs text-text-muted">
                        Waiting for everyone else...
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* DISCUSSION PHASE */}
              {phase === "discussion" && (
                <div className="mt-8">
                  <p className="text-[10px] font-black tracking-[0.25em] text-accent">
                    PHASE 02 · DISCUSSION
                  </p>
                  <h2 className="mt-2 font-heading text-2xl font-bold sm:text-3xl">
                    Compare the clues.
                  </h2>
                  <p className="mt-2 text-sm text-text-muted">
                    Discuss what everyone said. Who sounds suspicious?
                  </p>

                  <div className="mt-6 space-y-3">
                    {clues.map((clue) => (
                      <div
                        key={clue.participant_id}
                        className="rounded-2xl border border-border bg-bg p-4"
                      >
                        <p className="text-xs font-bold text-primary">
                          {clue.display_name}
                        </p>
                        <p className="mt-2 text-sm leading-relaxed">
                          {clue.clue_text}
                        </p>
                      </div>
                    ))}
                  </div>

                  {isAdmin && (
                    <button
                      onClick={() => adminPhaseAction("start_impostor_voting")}
                      disabled={adminActionLoading}
                      className="mt-6 w-full rounded-xl bg-primary px-6 py-4 font-bold text-white transition hover:bg-primary-hover disabled:opacity-40"
                    >
                      {adminActionLoading ? "Moving on..." : "Start the vote →"}
                    </button>
                  )}

                  {!isAdmin && (
                    <p className="mt-6 rounded-xl border border-border bg-bg p-4 text-center text-xs text-text-muted">
                      The admin will start the vote when discussion is over.
                    </p>
                  )}
                </div>
              )}

              {/* VOTING PHASE */}
              {phase === "voting" && (
                <div className="mt-8">
                  <p className="text-[10px] font-black tracking-[0.25em] text-accent">
                    PHASE 03 · VOTING
                  </p>
                  <h2 className="mt-2 font-heading text-2xl font-bold sm:text-3xl">
                    Who's the impostor?
                  </h2>
                  <p className="mt-2 text-sm text-text-muted">
                    Choose the person you think received the different word. You
                    cannot vote for yourself.
                  </p>

                  {!roundState.my_vote_submitted ? (
                    <>
                      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {participants
                          .filter(
                            (participant) =>
                              participant.id !== currentParticipantId,
                          )
                          .map((participant) => (
                            <button
                              key={participant.id}
                              onClick={() => setSelectedVote(participant.id)}
                              className={`rounded-2xl border p-4 text-center transition ${
                                selectedVote === participant.id
                                  ? "border-accent bg-accent/10 ring-1 ring-accent/40"
                                  : "border-border bg-bg hover:border-primary/50"
                              }`}
                            >
                              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-surface-hover font-heading text-lg font-bold text-primary">
                                {participant.display_name
                                  .charAt(0)
                                  .toUpperCase()}
                              </span>
                              <p className="mt-3 truncate text-sm font-bold">
                                {participant.display_name}
                              </p>
                            </button>
                          ))}
                      </div>

                      <button
                        onClick={castVote}
                        disabled={!selectedVote || submitting}
                        className="mt-6 w-full rounded-xl bg-primary px-6 py-4 font-bold text-white transition hover:bg-primary-hover disabled:opacity-40"
                      >
                        {submitting ? "Casting vote..." : "Lock in my vote ↗"}
                      </button>
                    </>
                  ) : (
                    <div className="mt-6 rounded-2xl border border-success/30 bg-success/5 p-5">
                      <p className="font-bold text-success">
                        ✓ Your vote has been submitted.
                      </p>
                      <p className="mt-1 text-xs text-text-muted">
                        Your choice is secret. Waiting for the others.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* IMPOSTOR GUESSING PHASE */}
              {phase === "guessing" && (
                <div className="mt-8">
                  <p className="text-[10px] font-black tracking-[0.25em] text-accent">
                    PHASE 04 · FINAL GUESS
                  </p>

                  {secret?.is_impostor ? (
                    <>
                      <h2 className="mt-2 font-heading text-2xl font-bold sm:text-3xl">
                        One last chance.
                      </h2>
                      <p className="mt-2 text-sm text-text-muted">
                        The votes are in. Can you guess the word everyone else
                        received?
                      </p>

                      <div className="mt-6 space-y-3">
                        <input
                          value={guessInput}
                          onChange={(event) =>
                            setGuessInput(event.target.value)
                          }
                          maxLength={80}
                          placeholder="What was their word?"
                          className="w-full rounded-2xl border border-border bg-bg p-4 text-sm outline-none transition placeholder:text-text-subtle focus:border-primary"
                        />
                        <button
                          onClick={submitGuess}
                          disabled={!guessInput.trim() || submitting}
                          className="w-full rounded-xl bg-primary px-6 py-4 font-bold text-white transition hover:bg-primary-hover disabled:opacity-40"
                        >
                          {submitting
                            ? "Submitting..."
                            : "Make my final guess ↗"}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="rounded-2xl border border-border bg-bg p-6">
                      <h2 className="font-heading text-2xl font-bold">
                        The impostor is making a final guess.
                      </h2>
                      <p className="mt-2 text-sm text-text-muted">
                        The votes are locked. Let's see if they can figure out
                        the group's word.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* REVEAL */}
              {phase === "revealed" && results && (
                <div className="mt-8">
                  <p className="text-[10px] font-black tracking-[0.25em] text-accent">
                    THE REVEAL
                  </p>
                  <h2 className="mt-2 font-heading text-3xl font-bold">
                    The truth is out.
                  </h2>

                  <div className="mt-6 rounded-2xl border border-primary/30 bg-primary/5 p-6">
                    <p className="text-xs text-text-muted">THE IMPOSTOR WAS</p>
                    <h3 className="mt-2 font-heading text-3xl font-bold">
                      {results.impostor_name}
                    </h3>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-border bg-bg p-5">
                      <p className="text-[10px] font-bold tracking-widest text-text-subtle">
                        GROUP WORD
                      </p>
                      <p className="mt-2 font-heading text-2xl font-bold">
                        {results.group_word}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-border bg-bg p-5">
                      <p className="text-[10px] font-bold tracking-widest text-text-subtle">
                        IMPOSTOR'S WORD
                      </p>
                      <p className="mt-2 font-heading text-2xl font-bold">
                        {results.impostor_word}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`mt-4 rounded-2xl border p-5 ${
                      results.impostor_won
                        ? "border-accent/40 bg-accent/5"
                        : "border-success/30 bg-success/5"
                    }`}
                  >
                    <p className="font-heading text-xl font-bold">
                      {results.impostor_won
                        ? "The impostor got away with it. 🫢"
                        : "The group caught the impostor. 🎯"}
                    </p>
                    <p className="mt-2 text-sm text-text-muted">
                      {results.impostor_guess
                        ? `Their final guess: "${results.impostor_guess}".`
                        : "No final guess was recorded."}
                    </p>
                  </div>

                  <div className="mt-6">
                    <p className="mb-3 text-xs font-bold tracking-widest text-text-subtle">
                      THE VOTE
                    </p>
                    <div className="space-y-2">
                      {(results.vote_totals ?? []).map((vote, index) => (
                        <div
                          key={`${vote.participant}-${index}`}
                          className="flex items-center justify-between rounded-xl border border-border bg-bg p-4"
                        >
                          <span className="text-sm font-semibold">
                            {vote.participant}
                          </span>
                          <span className="font-heading font-bold text-primary">
                            {vote.votes} votes
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {isAdmin && (
                    <button
                      onClick={startRound}
                      disabled={starting}
                      className="mt-7 w-full rounded-xl bg-primary px-6 py-4 font-bold text-white transition hover:bg-primary-hover disabled:opacity-40"
                    >
                      {starting ? "Preparing..." : "Play another round ↗"}
                    </button>
                  )}

                  {!isAdmin && (
                    <p className="mt-7 rounded-xl border border-border bg-bg p-4 text-center text-xs text-text-muted">
                      Waiting for the admin to start another round...
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* LIVE STATUS */}
            <aside className="flex flex-col gap-5">
              <section className="rounded-3xl border border-border bg-surface p-6">
                <p className="text-[10px] font-bold tracking-[0.25em] text-text-subtle">
                  ROUND STATUS
                </p>
                <h2 className="mt-2 font-heading text-2xl font-bold">
                  {phase === "clues"
                    ? "Clues are coming in."
                    : phase === "discussion"
                      ? "Time to investigate."
                      : phase === "voting"
                        ? "The votes are coming in."
                        : phase === "guessing"
                          ? "Final guess."
                          : "Case closed."}
                </h2>

                <div className="mt-6">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs text-text-muted">
                      Clues submitted
                    </span>
                    <span className="font-heading font-bold tabular-nums">
                      {roundState.clue_count}/{roundState.total_players}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-hover">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-500"
                      style={{ width: `${clueProgress}%` }}
                    />
                  </div>
                </div>

                <div className="mt-5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs text-text-muted">
                      Votes submitted
                    </span>
                    <span className="font-heading font-bold tabular-nums">
                      {roundState.vote_count}/{roundState.total_players}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-hover">
                    <div
                      className="h-full rounded-full bg-accent transition-all duration-500"
                      style={{ width: `${voteProgress}%` }}
                    />
                  </div>
                </div>
              </section>

              {/* ADMIN PHASE CONTROLS */}
              {isAdmin && phase === "clues" && (
                <section className="rounded-3xl border border-border bg-surface p-6">
                  <p className="text-[10px] font-bold tracking-[0.25em] text-primary">
                    ADMIN CONTROL
                  </p>
                  <h3 className="mt-2 font-heading text-xl font-bold">
                    Ready to discuss?
                  </h3>
                  <p className="mt-2 text-sm text-text-muted">
                    Everyone must submit a clue before discussion begins.
                  </p>
                  <button
                    onClick={() =>
                      adminPhaseAction("start_impostor_discussion")
                    }
                    disabled={
                      adminActionLoading ||
                      roundState.clue_count !== roundState.total_players
                    }
                    className="mt-5 w-full rounded-xl bg-primary px-5 py-3 font-bold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {adminActionLoading
                      ? "Starting..."
                      : roundState.clue_count === roundState.total_players
                        ? "Start discussion →"
                        : "Waiting for all clues"}
                  </button>
                </section>
              )}

              <section className="rounded-3xl border border-border bg-surface p-6">
                <p className="text-[10px] font-bold tracking-[0.25em] text-text-subtle">
                  YOUR STATUS
                </p>
                <p className="mt-3 font-heading text-xl font-bold">
                  {secret?.is_impostor
                    ? "You're the impostor."
                    : "You're in the group."}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-text-muted">
                  {phase === "clues"
                    ? roundState.my_clue_submitted
                      ? "Your clue is submitted."
                      : "You still need to submit your clue."
                    : phase === "voting"
                      ? roundState.my_vote_submitted
                        ? "Your vote is locked."
                        : "You haven't voted yet."
                      : "Keep an eye on the game."}
                </p>
              </section>
            </aside>
          </div>
        )}

        {error && (
          <div className="mt-6 rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">
            {error}
          </div>
        )}

        <footer className="mt-12 border-t border-border py-6 text-center">
          <p className="font-heading text-sm font-bold">
            nomin8<span className="text-primary">.</span>
          </p>
          <p className="mt-1 text-[10px] tracking-widest text-text-subtle">
            MADE FOR FRIENDS. POWERED BY WITTYSAGE.
          </p>
        </footer>
      </div>
    </main>
  );
}

export default ImpostorGame;
