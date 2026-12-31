import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";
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

type Phase =
  | "clues"
  | "discussion"
  | "voting"
  | "guessing"
  | "revealed";

type Round = {
  round_id: string;
  round_number: number;
  phase: Phase;
};

type RoundState = {
  phase: Phase;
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

const phases = [
  { id: "clues", label: "Clues", number: "01" },
  { id: "discussion", label: "Discussion", number: "02" },
  { id: "voting", label: "Voting", number: "03" },
  { id: "guessing", label: "Guess", number: "04" },
  { id: "revealed", label: "Reveal", number: "05" },
] as const;

const avatarColors = [
  "bg-[#b8ff68]/10 text-[#b8ff68]",
  "bg-[#a78bfa]/15 text-[#a78bfa]",
  "bg-[#ff83b3]/10 text-[#ff83b3]",
  "bg-[#78d9ff]/10 text-[#78d9ff]",
  "bg-[#ffba75]/10 text-[#ffba75]",
];

const buttonStyle =
  "flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white transition hover:bg-primary-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40";

const panelStyle =
  "rounded-2xl border border-border bg-surface";

const inputStyle =
  "w-full rounded-xl border border-border bg-bg px-4 py-3 text-sm outline-none transition placeholder:text-text-subtle focus:border-primary";

function firstRow<T>(data: T | T[] | null): T | null {
  return Array.isArray(data) ? data[0] ?? null : data;
}

function getError(error: unknown, fallback: string) {
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }

  return fallback;
}

function getInitial(name: string) {
  return name.trim().charAt(0).toUpperCase() || "?";
}

function getProgress(count: number, total: number) {
  if (!total) return 0;
  return Math.min(100, Math.max(0, (count / total) * 100));
}

function Avatar({
  name,
  index,
  size = "normal",
}: {
  name: string;
  index: number;
  size?: "small" | "normal" | "large";
}) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-xl font-heading font-bold ${
        avatarColors[index % avatarColors.length]
      } ${
        size === "small"
          ? "h-8 w-8 text-xs"
          : size === "large"
            ? "h-12 w-12 text-xl"
            : "h-10 w-10 text-sm"
      }`}
    >
      {getInitial(name)}
    </span>
  );
}

function ProgressBar({
  label,
  count,
  total,
  color,
  reducedMotion,
}: {
  label: string;
  count: number;
  total: number;
  color: string;
  reducedMotion: boolean;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="text-text-muted">{label}</span>
        <span className="font-semibold tabular-nums text-text">
          {count}/{total}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={count}
        className="h-2 overflow-hidden rounded-full bg-surface-hover"
      >
        <motion.div
          initial={false}
          animate={{ width: `${getProgress(count, total)}%` }}
          transition={
            reducedMotion
              ? { duration: 0 }
              : { duration: 0.5, ease: "easeOut" }
          }
          className={`h-full rounded-full ${color}`}
        />
      </div>
    </div>
  );
}

function WaitingCard({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-bg p-4">
      <p className="text-sm font-bold text-text">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-text-muted">
        {description}
      </p>
    </div>
  );
}

function PhaseHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div>
      <p className="text-[10px] font-bold tracking-[0.2em] text-accent">
        {eyebrow}
      </p>

      <h2 className="mt-2 font-heading text-2xl font-bold tracking-tight sm:text-3xl">
        {title}
      </h2>

      <p className="mt-2 text-sm leading-relaxed text-text-muted">
        {description}
      </p>
    </div>
  );
}

function ImpostorGame() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion() ?? false;

  const refreshInProgress = useRef(false);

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
  const phaseIndex = phases.findIndex((item) => item.id === phase);

  const refreshGame = useCallback(async () => {
    if (!roomId || refreshInProgress.current) return;

    refreshInProgress.current = true;

    try {
      const { data: roomData, error: roomError } = await supabase
        .from("rooms")
        .select("id, group_name, status")
        .eq("id", roomId)
        .single();

      if (roomError || !roomData) {
        throw new Error("We couldn't find this room.");
      }

      setRoom(roomData);

      const { data: participantData, error: participantError } =
        await supabase
          .from("participants")
          .select("id, user_id, display_name, role")
          .eq("room_id", roomId)
          .order("joined_at", { ascending: true });

      if (participantError) {
        throw new Error("Couldn't load the players.");
      }

      setParticipants(participantData ?? []);

      const { data: activeRound, error: activeRoundError } =
        await supabase.rpc("get_active_impostor_round", {
          p_room_id: roomId,
        });

      if (activeRoundError) throw activeRoundError;

      const active = firstRow(
        activeRound as Round | Round[] | null,
      );

      if (!active) {
        setRound(null);
        setRoundState(null);
        setSecret(null);
        setClues([]);
        setResults(null);
        return;
      }

      setRound(active);

      const { data: stateData, error: stateError } =
        await supabase.rpc("get_impostor_round_state", {
          p_round_id: active.round_id,
        });

      if (stateError) throw stateError;

      const state = firstRow(
        stateData as RoundState | RoundState[] | null,
      );

      setRoundState(state);

      const currentPhase = state?.phase ?? active.phase;

      const { data: secretData, error: secretError } =
        await supabase.rpc("get_my_impostor_secret", {
          p_round_id: active.round_id,
        });

      if (!secretError) {
        setSecret(
          firstRow(secretData as Secret | Secret[] | null),
        );
      }

      if (currentPhase === "clues") {
        setClues([]);
      } else {
        const { data: clueData, error: clueError } =
          await supabase.rpc("get_impostor_clues_safe", {
            p_round_id: active.round_id,
          });

        if (!clueError) {
          setClues((clueData ?? []) as Clue[]);
        }
      }

      if (currentPhase === "revealed") {
        const { data: resultData, error: resultError } =
          await supabase.rpc("get_impostor_results", {
            p_round_id: active.round_id,
          });

        if (!resultError) {
          setResults(
            firstRow(resultData as Results | Results[] | null),
          );
        }
      } else {
        setResults(null);
      }
    } catch (err) {
      setError(getError(err, "Couldn't refresh the game."));
    } finally {
      refreshInProgress.current = false;
    }
  }, [roomId]);

  useEffect(() => {
    let active = true;

    async function initialise() {
      setLoading(true);
      setError("");

      try {
        if (!roomId) {
          throw new Error("No room was provided.");
        }

        const { data: userData, error: userError } =
          await supabase.auth.getUser();

        if (userError || !userData.user) {
          throw new Error("Please reconnect to your room.");
        }

        if (!active) return;

        setCurrentUserId(userData.user.id);

        const { data: participant, error: participantError } =
          await supabase
            .from("participants")
            .select("id")
            .eq("room_id", roomId)
            .eq("user_id", userData.user.id)
            .single();

        if (participantError || !participant) {
          throw new Error("You're not a participant in this room.");
        }

        if (!active) return;

        setCurrentParticipantId(participant.id);

        await refreshGame();
      } catch (err) {
        if (active) {
          setError(getError(err, "Couldn't join the game."));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void initialise();

    return () => {
      active = false;
    };
  }, [roomId, refreshGame]);

  useEffect(() => {
    if (!roomId || loading || !currentUserId) return;

    const interval = window.setInterval(() => {
      void refreshGame();
    }, 2500);

    return () => window.clearInterval(interval);
  }, [roomId, loading, currentUserId, refreshGame]);

  async function startRound() {
    if (!roomId || starting || !isAdmin) return;

    setStarting(true);
    setError("");

    try {
      const { error } = await supabase.rpc(
        "create_impostor_round_from_bank",
        { p_room_id: roomId },
      );

      if (error) throw error;

      setClueInput("");
      setGuessInput("");
      setSelectedVote("");
      setSecret(null);
      setResults(null);
      setClues([]);

      await refreshGame();
    } catch (err) {
      setError(getError(err, "Couldn't start the round."));
    } finally {
      setStarting(false);
    }
  }

  async function submitClue() {
    if (!round || !clueInput.trim() || submitting) return;

    setSubmitting(true);
    setError("");

    try {
      const { error } = await supabase.rpc("submit_impostor_clue", {
        p_round_id: round.round_id,
        p_clue: clueInput.trim(),
      });

      if (error) throw error;

      setClueInput("");
      await refreshGame();
    } catch (err) {
      setError(getError(err, "Couldn't submit your clue."));
    } finally {
      setSubmitting(false);
    }
  }

  async function adminPhaseAction(
    functionName:
      | "start_impostor_discussion"
      | "start_impostor_voting",
  ) {
    if (!round || !isAdmin || adminActionLoading) return;

    setAdminActionLoading(true);
    setError("");

    try {
      const { error } = await supabase.rpc(functionName, {
        p_round_id: round.round_id,
      });

      if (error) throw error;

      await refreshGame();
    } catch (err) {
      setError(getError(err, "Couldn't change the phase."));
    } finally {
      setAdminActionLoading(false);
    }
  }

  async function castVote() {
    if (!round || !selectedVote || submitting) return;

    setSubmitting(true);
    setError("");

    try {
      const { error } = await supabase.rpc("cast_impostor_vote", {
        p_round_id: round.round_id,
        p_accused_id: selectedVote,
      });

      if (error) throw error;

      setSelectedVote("");
      await refreshGame();
    } catch (err) {
      setError(getError(err, "Couldn't submit your vote."));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitGuess() {
    if (!round || !guessInput.trim() || submitting) return;

    setSubmitting(true);
    setError("");

    try {
      const { error } = await supabase.rpc("submit_impostor_guess", {
        p_round_id: round.round_id,
        p_guess: guessInput.trim(),
      });

      if (error) throw error;

      setGuessInput("");
      await refreshGame();
    } catch (err) {
      setError(getError(err, "Couldn't submit your guess."));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-bg px-5 text-text">
        <div className="text-center">
          <div className="relative mx-auto mb-5 h-14 w-14">
            <div className="absolute inset-0 rounded-2xl border border-primary/30" />

            <div className="absolute inset-0 animate-spin rounded-2xl border-2 border-transparent border-t-primary motion-reduce:animate-none" />

            <span className="absolute inset-0 grid place-items-center font-heading text-xl font-black text-primary">
              ?
            </span>
          </div>

          <p className="font-heading text-sm font-bold">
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
      <main className="grid min-h-screen place-items-center bg-bg px-5 text-center text-text">
        <section className="w-full sm:w-[420px]">
          <p className="font-heading text-6xl font-black text-primary">
            ?
          </p>

          <h1 className="mt-4 font-heading text-2xl font-bold">
            We lost the room.
          </h1>

          <p className="mt-2 text-sm text-text-muted">
            {error || "This room couldn't be found."}
          </p>

          <button
            onClick={() => navigate("/")}
            className={`${buttonStyle} mx-auto mt-6`}
          >
            Back home
          </button>
        </section>
      </main>
    );
  }

  if (room.status === "expired" || room.status === "closed") {
    return (
      <main className="grid min-h-screen place-items-center bg-bg px-5 text-center text-text">
        <section className={`${panelStyle} w-full p-7 sm:w-[420px]`}>
          <p className="text-[10px] font-bold tracking-[0.25em] text-primary">
            CASE CLOSED
          </p>

          <h1 className="mt-3 font-heading text-2xl font-bold">
            The game is over.
          </h1>

          <p className="mt-2 text-sm text-text-muted">
            This room has ended or expired.
          </p>

          <button
            onClick={() => navigate("/")}
            className={`${buttonStyle} mx-auto mt-6`}
          >
            Back home
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-bg text-text">
      {/* AMBIENT LIGHT */}
      <div className="pointer-events-none absolute -top-40 right-0 h-80 w-80 rounded-full bg-primary/10 blur-[110px]" />

      <div className="pointer-events-none absolute top-[45%] -left-40 h-80 w-80 rounded-full bg-accent/5 blur-[110px]" />

      {/* HEADER */}
      <header className="relative z-10 flex h-[68px] items-center justify-between border-b border-border px-5 sm:px-8 lg:px-12">
        <div className="min-w-0">
          <button
            onClick={() => navigate("/")}
            className="font-heading text-xl font-bold tracking-tight sm:text-2xl"
          >
            nomin8<span className="text-primary">.</span>
          </button>

          <p className="mt-0.5 truncate text-[11px] text-text-subtle">
            {room.group_name}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {round && (
            <span className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[10px] font-bold tabular-nums text-text-muted">
              R{String(round.round_number).padStart(2, "0")}
            </span>
          )}

          <span className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-[10px] font-bold tracking-wider text-primary">
            IMPOSTOR
          </span>
        </div>
      </header>

      <div className="relative z-10 mx-auto w-full px-5 py-6 sm:px-8 lg:px-12 xl:px-16">
        {/* INTRO */}
        <section className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-accent" />

              <p className="text-[10px] font-bold tracking-[0.25em] text-accent">
                TRUST ISSUES, ACTIVATED.
              </p>
            </div>

            <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
              Someone's lying
              <span className="text-primary">.</span>
            </h1>

            <p className="mt-2 text-sm text-text-muted">
              One different word. A room full of suspects.
            </p>
          </div>

          <div className="hidden items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 sm:flex">
            <span className="flex -space-x-2">
              {participants.slice(0, 5).map((participant, index) => (
                <span
                  key={participant.id}
                  className={`grid h-8 w-8 place-items-center rounded-full border-2 border-surface text-[10px] font-bold ${
                    avatarColors[index % avatarColors.length]
                  }`}
                >
                  {getInitial(participant.display_name)}
                </span>
              ))}
            </span>

            <span className="text-xs text-text-muted">
              {participants.length} players
            </span>
          </div>
        </section>

        {/* PLAYER ROSTER */}
        <section className={`${panelStyle} mb-5 p-4 sm:p-5`}>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold tracking-[0.2em] text-text-subtle">
                THE SUSPECTS
              </p>

              <h2 className="mt-1 font-heading text-base font-bold">
                Everybody looks innocent.
              </h2>
            </div>

            <span className="rounded-lg bg-bg px-3 py-1.5 text-xs font-bold text-text-muted">
              {participants.length} in
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {participants.map((participant, index) => {
              const isMe =
                participant.id === currentParticipantId;

              return (
                <div
                  key={participant.id}
                  className={`flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 ${
                    isMe
                      ? "border-accent/40 bg-accent/5"
                      : "border-border bg-bg"
                  }`}
                >
                  <Avatar
                    name={participant.display_name}
                    index={index}
                    size="small"
                  />

                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">
                      {participant.display_name}
                    </p>

                    {isMe && (
                      <p className="text-[9px] font-bold text-accent">
                        YOU
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* PHASE TRACKER */}
        {round && phase && (
          <section className={`${panelStyle} mb-5 p-2 sm:p-3`}>
            <div className="grid grid-cols-5 gap-1">
              {phases.map((item, index) => {
                const active = index === phaseIndex;
                const completed = index < phaseIndex;

                return (
                  <div
                    key={item.id}
                    className={`relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center ${
                      active
                        ? "bg-primary/10 text-primary"
                        : completed
                          ? "text-text-muted"
                          : "text-text-subtle"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={
                          reducedMotion
                            ? undefined
                            : "impostor-phase-indicator"
                        }
                        className="absolute inset-0 rounded-xl border border-primary/30"
                      />
                    )}

                    <span className="text-[10px] font-black tabular-nums">
                      {completed ? "✓" : item.number}
                    </span>

                    <span className="text-[9px] font-semibold sm:text-xs">
                      {item.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ERRORS */}
        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-error/30 bg-error/5 px-4 py-3 text-sm text-error"
          >
            {error}
          </div>
        )}

        {/* WAITING TO START */}
        {!round && (
          <motion.section
            initial={
              reducedMotion ? false : { opacity: 0, y: 10 }
            }
            animate={{ opacity: 1, y: 0 }}
            className={`${panelStyle} relative overflow-hidden p-6 sm:p-10`}
          >
            <div className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full bg-primary/10 blur-[70px]" />

            <div className="relative flex flex-col items-center text-center">
              {/* CUSTOM GAME ART */}
              <div className="relative mb-5 grid h-24 w-24 place-items-center">
                <div className="absolute inset-0 rotate-12 rounded-3xl border border-primary/20 bg-primary/5" />

                <div className="absolute inset-2 -rotate-12 rounded-2xl border border-accent/20 bg-accent/5" />

                <div className="relative grid h-16 w-16 place-items-center rounded-2xl border border-border bg-bg font-heading text-4xl font-black text-primary">
                  ?
                </div>

                <span className="absolute -right-2 top-2 rounded-lg bg-accent px-2 py-1 text-[9px] font-black text-[#151515]">
                  SUS
                </span>
              </div>

              <p className="text-[10px] font-bold tracking-[0.25em] text-primary">
                THE GAME IS READY
              </p>

              <h2 className="mt-3 font-heading text-2xl font-bold tracking-tight sm:text-3xl">
                Who's the impostor?
              </h2>

              <p className="mt-3 text-sm leading-relaxed text-text-muted sm:w-[380px]">
                Everyone gets a secret word. One person gets a
                different one. Give clues, read the room and figure
                out who's pretending.
              </p>

              <div className="mt-6 grid w-full grid-cols-3 gap-2 sm:w-[380px]">
                {[
                  ["01", "Give clues"],
                  ["02", "Read people"],
                  ["03", "Find the liar"],
                ].map(([number, label]) => (
                  <div
                    key={number}
                    className="rounded-xl border border-border bg-bg p-3"
                  >
                    <p className="font-heading text-lg font-bold text-primary">
                      {number}
                    </p>

                    <p className="mt-1 text-[10px] text-text-muted">
                      {label}
                    </p>
                  </div>
                ))}
              </div>

              {isAdmin ? (
                <button
                  onClick={startRound}
                  disabled={starting || participants.length < 3}
                  className={`${buttonStyle} mt-6 w-full sm:w-auto sm:px-8`}
                >
                  {starting ? "Setting things up..." : "Start the round"}
                  {!starting && <span>↗</span>}
                </button>
              ) : (
                <div className="mt-6 w-full sm:w-[380px]">
                  <WaitingCard
                    title="Waiting for the admin."
                    description="The suspicion starts soon."
                  />
                </div>
              )}

              {participants.length < 3 && (
                <p className="mt-3 text-xs text-text-subtle">
                  At least 3 players are needed.
                </p>
              )}
            </div>
          </motion.section>
        )}

        {/* GAMEPLAY */}
        {round && roundState && (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,0.85fr)]">
            {/* MAIN GAME PANEL */}
            <section className={`${panelStyle} min-w-0 p-4 sm:p-6`}>
              {/* SECRET WORD */}
              <div className="relative overflow-hidden rounded-2xl border border-primary/30 bg-primary/5 p-4 sm:p-5">
                <div className="pointer-events-none absolute -right-8 -top-12 h-40 w-40 rounded-full bg-primary/15 blur-[60px]" />

                <div className="relative flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-primary" />

                      <p className="text-[10px] font-bold tracking-[0.2em] text-primary">
                        FOR YOUR EYES ONLY
                      </p>
                    </div>

                    <p className="mt-3 text-xs text-text-muted">
                      Your secret word
                    </p>

                    {secret ? (
                      <>
                        <motion.h2
                          key={`${round.round_id}-${secret.secret_word}`}
                          initial={
                            reducedMotion
                              ? false
                              : { opacity: 0, y: 8 }
                          }
                          animate={{ opacity: 1, y: 0 }}
                          className="mt-1 break-words font-heading text-3xl font-bold tracking-tight sm:text-4xl"
                        >
                          {secret.secret_word}
                        </motion.h2>

                        <p className="mt-3 text-xs leading-relaxed text-text-muted">
                          {secret.is_impostor
                            ? "Different word. Same confidence. Try not to look suspicious."
                            : "This is the group's word. Give a clue without giving everything away."}
                        </p>
                      </>
                    ) : (
                      <p className="mt-3 text-sm text-text-muted">
                        Your secret is loading...
                      </p>
                    )}
                  </div>

                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-primary/20 bg-bg font-heading text-xl font-black text-primary">
                    ?
                  </div>
                </div>
              </div>

              {/* ANIMATED PHASE CONTENT */}
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${round.round_id}-${phase}`}
                  initial={
                    reducedMotion
                      ? false
                      : { opacity: 0, y: 12 }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  exit={
                    reducedMotion
                      ? undefined
                      : { opacity: 0, y: -8 }
                  }
                  transition={{
                    duration: reducedMotion ? 0 : 0.25,
                  }}
                  className="mt-6"
                >
                  {/* CLUES */}
                  {phase === "clues" && (
                    <>
                      <PhaseHeading
                        eyebrow="01 / THE CLUES"
                        title="Say enough. Not too much."
                        description="Describe your word without saying it. Everyone is listening."
                      />

                      {!roundState.my_clue_submitted ? (
                        <div className="mt-5 space-y-3">
                          <label
                            htmlFor="impostor-clue"
                            className="sr-only"
                          >
                            Your clue
                          </label>

                          <textarea
                            id="impostor-clue"
                            value={clueInput}
                            onChange={(event) =>
                              setClueInput(event.target.value)
                            }
                            maxLength={120}
                            rows={3}
                            placeholder="Something like..."
                            className={`${inputStyle} resize-none`}
                          />

                          <div className="flex items-center justify-between gap-3">
                            <span className="text-[11px] tabular-nums text-text-subtle">
                              {clueInput.length}/120
                            </span>

                            <button
                              onClick={submitClue}
                              disabled={
                                !clueInput.trim() || submitting
                              }
                              className={buttonStyle}
                            >
                              {submitting
                                ? "Submitting..."
                                : "Lock in clue"}
                              {!submitting && <span>↗</span>}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-5 rounded-xl border border-success/30 bg-success/5 p-4">
                          <p className="text-sm font-bold text-success">
                            ✓ Clue locked in.
                          </p>

                          <p className="mt-1 text-xs text-text-muted">
                            Waiting for the others to expose
                            themselves.
                          </p>
                        </div>
                      )}
                    </>
                  )}

                  {/* DISCUSSION */}
                  {phase === "discussion" && (
                    <>
                      <PhaseHeading
                        eyebrow="02 / THE DISCUSSION"
                        title="Interesting. Very interesting."
                        description="Compare the clues. Question everything. Who sounds a little too confident?"
                      />

                      <div className="mt-5 space-y-2">
                        {clues.map((clue, index) => {
                          const participantIndex =
                            participants.findIndex(
                              (participant) =>
                                participant.id ===
                                clue.participant_id,
                            );

                          return (
                            <motion.div
                              key={clue.participant_id}
                              initial={
                                reducedMotion
                                  ? false
                                  : { opacity: 0, y: 8 }
                              }
                              animate={{ opacity: 1, y: 0 }}
                              transition={{
                                delay: reducedMotion
                                  ? 0
                                  : Math.min(index * 0.05, 0.3),
                              }}
                              className="flex gap-3 rounded-xl border border-border bg-bg p-3 sm:p-4"
                            >
                              <Avatar
                                name={clue.display_name}
                                index={Math.max(
                                  0,
                                  participantIndex,
                                )}
                              />

                              <div className="min-w-0">
                                <p className="text-xs font-bold text-primary">
                                  {clue.display_name}
                                </p>

                                <p className="mt-1 break-words text-sm leading-relaxed">
                                  {clue.clue_text}
                                </p>
                              </div>
                            </motion.div>
                          );
                        })}

                        {!clues.length && (
                          <p className="rounded-xl border border-border bg-bg p-4 text-sm text-text-muted">
                            The clues are loading...
                          </p>
                        )}
                      </div>

                      {isAdmin ? (
                        <button
                          onClick={() =>
                            adminPhaseAction(
                              "start_impostor_voting",
                            )
                          }
                          disabled={adminActionLoading}
                          className={`${buttonStyle} mt-5 w-full`}
                        >
                          {adminActionLoading
                            ? "Moving on..."
                            : "Start the vote"}
                          {!adminActionLoading && <span>→</span>}
                        </button>
                      ) : (
                        <div className="mt-5">
                          <WaitingCard
                            title="Discuss amongst yourselves."
                            description="The admin will start the vote when everyone's ready."
                          />
                        </div>
                      )}
                    </>
                  )}

                  {/* VOTING */}
                  {phase === "voting" && (
                    <>
                      <PhaseHeading
                        eyebrow="03 / THE ACCUSATION"
                        title="Point fingers."
                        description="Pick the person you think received the different word. You can't vote for yourself."
                      />

                      {!roundState.my_vote_submitted ? (
                        <>
                          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {participants
                              .filter(
                                (participant) =>
                                  participant.id !==
                                  currentParticipantId,
                              )
                              .map((participant) => {
                                const index =
                                  participants.findIndex(
                                    (item) =>
                                      item.id ===
                                      participant.id,
                                  );

                                const selected =
                                  selectedVote === participant.id;

                                return (
                                  <motion.button
                                    key={participant.id}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() =>
                                      setSelectedVote(
                                        participant.id,
                                      )
                                    }
                                    whileTap={
                                      reducedMotion
                                        ? undefined
                                        : { scale: 0.96 }
                                    }
                                    className={`relative flex min-h-[112px] flex-col items-center justify-center rounded-xl border p-3 text-center transition ${
                                      selected
                                        ? "border-accent bg-accent/10 ring-1 ring-accent/40"
                                        : "border-border bg-bg hover:border-primary/50"
                                    }`}
                                  >
                                    {selected && (
                                      <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-accent text-[10px] font-black text-[#151515]">
                                        ✓
                                      </span>
                                    )}

                                    <Avatar
                                      name={
                                        participant.display_name
                                      }
                                      index={index}
                                      size="large"
                                    />

                                    <p className="mt-2 w-full truncate text-xs font-bold sm:text-sm">
                                      {participant.display_name}
                                    </p>

                                    <p className="mt-1 text-[10px] text-text-subtle">
                                      {selected
                                        ? "Suspicious."
                                        : "Accuse?"}
                                    </p>
                                  </motion.button>
                                );
                              })}
                          </div>

                          <div className="mt-4 rounded-xl border border-border bg-bg px-4 py-3">
                            <p className="text-[10px] font-bold tracking-wider text-text-subtle">
                              YOUR ACCUSATION
                            </p>

                            <p className="mt-1 text-sm font-bold">
                              {selectedVote
                                ? participants.find(
                                    (participant) =>
                                      participant.id ===
                                      selectedVote,
                                  )?.display_name
                                : "Nobody... yet."}
                            </p>
                          </div>

                          <button
                            onClick={castVote}
                            disabled={!selectedVote || submitting}
                            className={`${buttonStyle} mt-3 w-full`}
                          >
                            {submitting
                              ? "Casting vote..."
                              : "Lock in my vote"}
                            {!submitting && <span>↗</span>}
                          </button>
                        </>
                      ) : (
                        <div className="mt-5 rounded-xl border border-success/30 bg-success/5 p-4">
                          <p className="text-sm font-bold text-success">
                            ✓ Accusation submitted.
                          </p>

                          <p className="mt-1 text-xs text-text-muted">
                            Your choice is secret. Now we wait.
                          </p>
                        </div>
                      )}
                    </>
                  )}

                  {/* FINAL GUESS */}
                  {phase === "guessing" && (
                    <>
                      {secret?.is_impostor ? (
                        <>
                          <PhaseHeading
                            eyebrow="04 / ONE LAST CHANCE"
                            title="Think fast."
                            description="Can you guess the word everyone else received?"
                          />

                          <div className="mt-5 space-y-3">
                            <label
                              htmlFor="impostor-guess"
                              className="sr-only"
                            >
                              Your final guess
                            </label>

                            <input
                              id="impostor-guess"
                              value={guessInput}
                              onChange={(event) =>
                                setGuessInput(
                                  event.target.value,
                                )
                              }
                              maxLength={80}
                              placeholder="Their word was..."
                              className={inputStyle}
                            />

                            <button
                              onClick={submitGuess}
                              disabled={
                                !guessInput.trim() || submitting
                              }
                              className={`${buttonStyle} w-full`}
                            >
                              {submitting
                                ? "Submitting..."
                                : "Make my final guess"}
                              {!submitting && <span>↗</span>}
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="rounded-2xl border border-accent/30 bg-accent/5 p-5">
                          <p className="text-[10px] font-bold tracking-[0.2em] text-accent">
                            04 / THE FINAL GUESS
                          </p>

                          <h2 className="mt-3 font-heading text-2xl font-bold">
                            It's not over yet.
                          </h2>

                          <p className="mt-2 text-sm leading-relaxed text-text-muted">
                            The votes are locked. The impostor is
                            making one final guess.
                          </p>

                          <div className="mt-5 flex items-center gap-1.5">
                            {[0, 1, 2].map((dot) => (
                              <motion.span
                                key={dot}
                                animate={
                                  reducedMotion
                                    ? undefined
                                    : {
                                        opacity: [0.3, 1, 0.3],
                                        y: [0, -4, 0],
                                      }
                                }
                                transition={{
                                  duration: 1.2,
                                  delay: dot * 0.15,
                                  repeat: Infinity,
                                }}
                                className="h-2 w-2 rounded-full bg-accent"
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* THE REVEAL */}
                  {phase === "revealed" && (
                    <>
                      {!results ? (
                        <div className="rounded-xl border border-border bg-bg p-5 text-center">
                          <p className="font-heading text-lg font-bold">
                            Putting the pieces together...
                          </p>

                          <p className="mt-2 text-xs text-text-muted">
                            The reveal is loading.
                          </p>
                        </div>
                      ) : (
                        <>
                          <div className="relative overflow-hidden rounded-2xl border border-primary/30 bg-primary/5 p-5 text-center sm:p-7">
                            <div className="pointer-events-none absolute -top-20 left-1/2 h-52 w-52 -translate-x-1/2 rounded-full bg-primary/20 blur-[70px]" />

                            <div className="relative">
                              <p className="text-[10px] font-bold tracking-[0.3em] text-primary">
                                THE IMPOSTOR WAS
                              </p>

                              <motion.div
                                initial={
                                  reducedMotion
                                    ? false
                                    : {
                                        opacity: 0,
                                        scale: 0.8,
                                        y: 15,
                                      }
                                }
                                animate={{
                                  opacity: 1,
                                  scale: 1,
                                  y: 0,
                                }}
                                transition={{
                                  duration: reducedMotion
                                    ? 0
                                    : 0.45,
                                  type: "spring",
                                  bounce: 0.35,
                                }}
                                className="mx-auto mt-4 grid h-20 w-20 place-items-center rounded-3xl border border-primary/30 bg-bg font-heading text-4xl font-black text-primary"
                              >
                                {getInitial(
                                  results.impostor_name,
                                )}
                              </motion.div>

                              <h2 className="mt-4 break-words font-heading text-3xl font-bold sm:text-4xl">
                                {results.impostor_name}
                                <span className="text-primary">
                                  .
                                </span>
                              </h2>

                              <p className="mt-2 text-xs text-text-muted">
                                Well. That explains a lot.
                              </p>
                            </div>
                          </div>

                          <div className="mt-3 grid grid-cols-2 gap-3">
                            <div className="rounded-xl border border-border bg-bg p-4">
                              <p className="text-[10px] font-bold tracking-wider text-text-subtle">
                                GROUP WORD
                              </p>

                              <p className="mt-2 break-words font-heading text-lg font-bold sm:text-xl">
                                {results.group_word}
                              </p>
                            </div>

                            <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                              <p className="text-[10px] font-bold tracking-wider text-primary">
                                IMPOSTOR WORD
                              </p>

                              <p className="mt-2 break-words font-heading text-lg font-bold sm:text-xl">
                                {results.impostor_word}
                              </p>
                            </div>
                          </div>

                          <div
                            className={`mt-3 rounded-xl border p-4 ${
                              results.impostor_won
                                ? "border-primary/30 bg-primary/5"
                                : "border-accent/30 bg-accent/5"
                            }`}
                          >
                            <p className="font-heading text-lg font-bold">
                              {results.impostor_won
                                ? "The impostor got away with it."
                                : "The group figured it out."}
                            </p>

                            <p className="mt-2 break-words text-xs text-text-muted">
                              {results.impostor_guess
                                ? `Final guess: “${results.impostor_guess}”`
                                : "No final guess was recorded."}
                            </p>
                          </div>

                          <div className="mt-5">
                            <p className="mb-3 text-[10px] font-bold tracking-[0.2em] text-text-subtle">
                              THE ACCUSATIONS
                            </p>

                            <div className="space-y-2">
                              {(results.vote_totals ?? []).map(
                                (vote, index) => (
                                  <div
                                    key={`${vote.participant}-${index}`}
                                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg px-4 py-3"
                                  >
                                    <span className="truncate text-sm font-semibold">
                                      {vote.participant}
                                    </span>

                                    <span className="shrink-0 text-xs font-bold tabular-nums text-primary">
                                      {vote.votes}{" "}
                                      {vote.votes === 1
                                        ? "vote"
                                        : "votes"}
                                    </span>
                                  </div>
                                ),
                              )}
                            </div>
                          </div>

                          {isAdmin ? (
                            <button
                              onClick={startRound}
                              disabled={starting}
                              className={`${buttonStyle} mt-5 w-full`}
                            >
                              {starting
                                ? "Preparing..."
                                : "Run it back"}
                              {!starting && <span>↗</span>}
                            </button>
                          ) : (
                            <div className="mt-5">
                              <WaitingCard
                                title="One more?"
                                description="Waiting for the admin to start another round."
                              />
                            </div>
                          )}
                        </>
                      )}
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </section>

            {/* SIDEBAR */}
            <aside className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              {/* ROUND STATUS */}
              <section className={`${panelStyle} p-4 sm:p-5`}>
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-bold tracking-[0.2em] text-text-subtle">
                    ROUND STATUS
                  </p>

                  <span className="flex items-center gap-1.5 text-[10px] font-semibold text-accent">
                    <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                    LIVE
                  </span>
                </div>

                <h3 className="mt-3 font-heading text-xl font-bold">
                  {phase === "clues"
                    ? "Collecting clues."
                    : phase === "discussion"
                      ? "Trust is disappearing."
                      : phase === "voting"
                        ? "Fingers are pointing."
                        : phase === "guessing"
                          ? "The final guess."
                          : "Case closed."}
                </h3>

                <div className="mt-5 space-y-5">
                  <ProgressBar
                    label="Clues submitted"
                    count={roundState.clue_count}
                    total={roundState.total_players}
                    color="bg-primary"
                    reducedMotion={reducedMotion}
                  />

                  <ProgressBar
                    label="Votes submitted"
                    count={roundState.vote_count}
                    total={roundState.total_players}
                    color="bg-accent"
                    reducedMotion={reducedMotion}
                  />
                </div>
              </section>

              {/* ADMIN CONTROL */}
              {isAdmin && phase === "clues" && (
                <section className={`${panelStyle} p-4 sm:p-5`}>
                  <p className="text-[10px] font-bold tracking-[0.2em] text-primary">
                    ADMIN CONTROL
                  </p>

                  <h3 className="mt-2 font-heading text-lg font-bold">
                    Ready to investigate?
                  </h3>

                  <p className="mt-2 text-xs leading-relaxed text-text-muted">
                    Everyone needs to submit a clue before
                    discussion begins.
                  </p>

                  <button
                    onClick={() =>
                      adminPhaseAction(
                        "start_impostor_discussion",
                      )
                    }
                    disabled={
                      adminActionLoading ||
                      roundState.clue_count !==
                        roundState.total_players
                    }
                    className={`${buttonStyle} mt-4 w-full`}
                  >
                    {adminActionLoading
                      ? "Starting..."
                      : roundState.clue_count ===
                          roundState.total_players
                        ? "Start discussion →"
                        : "Waiting for clues"}
                  </button>
                </section>
              )}

              {/* PERSONAL STATUS */}
              <section className={`${panelStyle} p-4 sm:p-5`}>
                <p className="text-[10px] font-bold tracking-[0.2em] text-text-subtle">
                  YOUR STATUS
                </p>

                {secret ? (
                  <>
                    <div
                      className={`mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-2 ${
                        secret.is_impostor
                          ? "bg-primary/10 text-primary"
                          : "bg-accent/10 text-accent"
                      }`}
                    >
                      <span className="text-xs font-bold">
                        {secret.is_impostor
                          ? "The impostor."
                          : "Part of the group."}
                      </span>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-text-muted">
                      {phase === "clues"
                        ? roundState.my_clue_submitted
                          ? "Your clue is locked."
                          : "You still need to submit a clue."
                        : phase === "discussion"
                          ? "Listen carefully. Somebody is improvising."
                          : phase === "voting"
                            ? roundState.my_vote_submitted
                              ? "Your vote is locked."
                              : "You haven't voted yet."
                            : phase === "guessing"
                              ? "Everything comes down to this."
                              : "Now you know the truth."}
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-xs text-text-muted">
                    Loading your private role...
                  </p>
                )}
              </section>

              {/* SMALL GAME TIP */}
              <section className="rounded-2xl border border-dashed border-border p-4">
                <p className="text-[10px] font-bold tracking-[0.2em] text-text-subtle">
                  UNREQUESTED ADVICE
                </p>

                <p className="mt-2 text-xs leading-relaxed text-text-muted">
                  {phase === "clues"
                    ? "Being suspiciously quiet is also suspicious."
                    : phase === "discussion"
                      ? "The loudest person isn't always the liar."
                      : phase === "voting"
                        ? "Confidence is not evidence."
                        : phase === "guessing"
                          ? "Sometimes the obvious answer is obvious."
                          : "Friendships remain under investigation."}
                </p>
              </section>
            </aside>
          </div>
        )}

        {/* FOOTER */}
        <footer className="mt-8 border-t border-border py-6 text-center">
          <p className="font-heading text-sm font-bold">
            nomin8<span className="text-primary">.</span>
          </p>

          <p className="mt-1 text-[10px] tracking-wider text-text-subtle">
            made for friends. powered by WittySage.
          </p>
        </footer>
      </div>
    </main>
  );
}

export default ImpostorGame;