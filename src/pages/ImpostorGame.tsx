import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { supabase } from "../lib/supabase";
import Footer from "../components/Footer";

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
  | "revote"
  | "guessing"
  | "revealed";

type ImpostorMode = "undercover" | "no_clue";

type Round = {
  round_id: string;
  round_number: number;
  phase: Phase;
  impostor_mode: ImpostorMode;
  session_id?: string | null;
  category_id?: string | null;
  difficulty?: string | null;
  impostor_count?: number;
  vote_round?: number;
};

type RoundState = {
  phase: Phase;
  total_players: number;
  clue_count: number;
  vote_count: number;
  my_clue_submitted: boolean;
  my_vote_submitted: boolean;
  is_impostor: boolean;
  is_moderator: boolean;
  impostor_count?: number;
  vote_round?: number;
};

type Secret = {
  is_impostor: boolean;
  secret_word: string | null;
  current_phase: string;
};

type Clue = {
  participant_id: string;
  display_name: string;
  clue_text: string;
  submitted_at: string;
};

type ClueTurn = {
  current_participant_id: string;
  current_display_name: string;
  turn_number: number;
  total_players: number;
  clues_submitted: number;
  is_my_turn: boolean;
};

type VoteTotal = {
  participant: string;
  votes: number;
};

type RevoteCandidate = { participant_id: string; display_name: string };

type Category = {
  id: string;
  slug: string;
  name: string;
  parent_id: string | null;
  parent_name: string | null;
  is_selectable: boolean;
  sort_order: number;
};
type SessionConfig = {
  session_id: string;
  status: string;
  round_mode: "fixed" | "continuous";
  max_rounds: number | null;
  difficulty_mode: "chosen" | "random";
  selected_difficulty: string | null;
  impostor_mode: ImpostorMode;
  rounds_played: number;
  categories: { id: string; slug: string; name: string }[];
} | null;

type SessionRoundSummary = {
  round_number: number;
  group_word: string;
  impostor_word: string;
  impostor_won: boolean;
  impostor_names: string[];
  selected_name: string | null;
  impostor_guess: string | null;
  vote_totals: VoteTotal[];
};

type SessionSummary = {
  session_id: string;
  rounds_played: number;
  impostor_wins: number;
  group_wins: number;
  rounds: SessionRoundSummary[];
};

type Results = {
  group_word: string;
  impostor_word: string;
  impostor_name: string;
  impostor_guess: string | null;
  impostor_won: boolean;
  impostor_names?: string[];
  impostor_count?: number;
  selected_name?: string | null;
  vote_totals: VoteTotal[];
};

const phases = [
  { id: "clues", label: "Clues", number: "01" },
  { id: "discussion", label: "Discussion", number: "02" },
  { id: "voting", label: "Vote", number: "03" },
  { id: "revote", label: "Revote", number: "04" },
  { id: "guessing", label: "Final guess", number: "05" },
  { id: "revealed", label: "Reveal", number: "06" },
] as const;

const avatarColors = [
  "bg-rose-500/15 text-rose-300",
  "bg-red-500/15 text-red-300",
  "bg-orange-500/15 text-orange-300",
  "bg-pink-500/15 text-pink-300",
  "bg-fuchsia-500/15 text-fuchsia-300",
];
const buttonStyle =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-rose-600 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-40";
const panelStyle =
  "rounded-2xl border border-rose-950/80 bg-[#1d1016] shadow-[0_18px_55px_rgba(0,0,0,.18)]";
const inputStyle =
  "w-full rounded-xl border border-rose-950 bg-[#10090d] px-4 py-3 text-sm text-rose-50 outline-none transition placeholder:text-rose-200/30 focus:border-rose-600";

function firstRow<T>(data: T | T[] | null): T | null {
  return Array.isArray(data) ? (data[0] ?? null) : data;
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
  const [clueTurn, setClueTurn] = useState<ClueTurn | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  const [sessionSummary, setSessionSummary] = useState<SessionSummary | null>(
    null,
  );
  const [revoteCandidates, setRevoteCandidates] = useState<RevoteCandidate[]>(
    [],
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [sessionConfig, setSessionConfig] = useState<SessionConfig>(null);
  const [showSetup, setShowSetup] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [roundMode, setRoundMode] = useState<"fixed" | "continuous">("fixed");
  const [maxRounds, setMaxRounds] = useState(5);
  const [difficultyMode, setDifficultyMode] = useState<"chosen" | "random">(
    "random",
  );
  const [difficulty, setDifficulty] = useState("medium");
  const [impostorMode, setImpostorMode] = useState<ImpostorMode>("undercover");
  const [clueInput, setClueInput] = useState("");
  const [guessInput, setGuessInput] = useState("");
  const [selectedVote, setSelectedVote] = useState("");
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [adminActionLoading, setAdminActionLoading] = useState(false);
  const [error, setError] = useState("");

  const currentParticipant = participants.find(
    (p) => p.id === currentParticipantId,
  );
  const isAdmin = currentParticipant?.role === "admin";
  const phase = roundState?.phase ?? round?.phase;
  const phaseIndex = phases.findIndex((item) => item.id === phase);
  const players = participants;
  const categoryGroups = categories.filter(
    (c) => c.is_selectable && c.slug !== "random",
  );
  const isFinalFixedRound =
    sessionConfig?.round_mode === "fixed" &&
    sessionConfig.max_rounds !== null &&
    sessionConfig.rounds_played >= sessionConfig.max_rounds;

  const refreshGame = useCallback(async () => {
    if (!roomId || refreshInProgress.current) return;
    refreshInProgress.current = true;
    try {
      const [
        { data: roomData, error: roomError },
        { data: participantData, error: participantError },
        { data: activeRound, error: activeRoundError },
        { data: categoryData, error: categoryError },
        { data: configData, error: configError },
      ] = await Promise.all([
        supabase
          .from("rooms")
          .select("id, group_name, status")
          .eq("id", roomId)
          .single(),
        supabase
          .from("participants")
          .select("id, user_id, display_name, role")
          .eq("room_id", roomId)
          .order("joined_at", { ascending: true }),
        supabase.rpc("get_active_impostor_round", { p_room_id: roomId }),
        supabase.rpc("get_impostor_categories"),
        supabase.rpc("get_impostor_session_config", { p_room_id: roomId }),
      ]);
      if (roomError || !roomData)
        throw new Error("We couldn't find this room.");
      if (participantError) throw new Error("Couldn't load the players.");
      if (activeRoundError) throw activeRoundError;
      if (categoryError) throw categoryError;
      if (configError) throw configError;
      const active = firstRow(activeRound as Round | Round[] | null);
      const config = firstRow(
        configData as SessionConfig | SessionConfig[] | null,
      );
      setRoom(roomData);
      setParticipants(participantData ?? []);
      setCategories((categoryData ?? []) as Category[]);
      setSessionConfig(config);
      if (!active || !active.session_id) {
        setRound(null);
        setRoundState(null);
        setSecret(null);
        setClues([]);
        setClueTurn(null);
        setResults(null);
        setSessionSummary(null);
        setRevoteCandidates([]);
        return;
      }
      const { data: stateData, error: stateError } = await supabase.rpc(
        "get_impostor_round_state",
        { p_round_id: active.round_id },
      );
      if (stateError) throw stateError;
      const state = firstRow(stateData as RoundState | RoundState[] | null);
      const currentPhase = state?.phase ?? active.phase;
      let mySecret: Secret | null = null;
      const { data: secretData, error: secretError } = await supabase.rpc(
        "get_my_impostor_secret",
        { p_round_id: active.round_id },
      );
      if (!secretError)
        mySecret = firstRow(secretData as Secret | Secret[] | null);
      let roundClues: Clue[] = [];
      let currentClueTurn: ClueTurn | null = null;
      if (currentPhase === "clues") {
        const { data, error } = await supabase.rpc("get_impostor_clue_turn", {
          p_round_id: active.round_id,
        });
        if (error) throw error;
        currentClueTurn = firstRow(data as ClueTurn | ClueTurn[] | null);
      } else {
        const { data, error } = await supabase.rpc("get_impostor_clues_safe", {
          p_round_id: active.round_id,
        });
        if (error) throw error;
        roundClues = (data ?? []) as Clue[];
      }
      let roundResults: Results | null = null;
      let currentRevoteCandidates: RevoteCandidate[] = [];
      if (currentPhase === "revote") {
        const { data, error } = await supabase.rpc(
          "get_impostor_revote_candidates",
          { p_round_id: active.round_id },
        );
        if (error) throw error;
        currentRevoteCandidates = (data ?? []) as RevoteCandidate[];
      }
      if (currentPhase === "revealed") {
        const { data, error } = await supabase.rpc("get_impostor_results", {
          p_round_id: active.round_id,
        });
        if (error) throw error;
        roundResults = firstRow(data as Results | Results[] | null);
      }
      let finishedSummary: SessionSummary | null = null;
      if (config?.status === "finished" && config.session_id) {
        const { data, error } = await supabase.rpc(
          "get_impostor_session_summary",
          { p_session_id: config.session_id },
        );
        if (error) throw error;
        finishedSummary = firstRow(
          data as SessionSummary | SessionSummary[] | null,
        );
      }
      setRound(active);
      setRoundState(state);
      setSecret(mySecret);
      setClues(roundClues);
      setClueTurn(currentClueTurn);
      setResults(roundResults);
      setSessionSummary(finishedSummary);
      setRevoteCandidates(currentRevoteCandidates);
      setError("");
    } catch (err) {
      setSecret(null);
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
        if (!roomId) throw new Error("No room was provided.");
        const { data: userData, error: userError } =
          await supabase.auth.getUser();
        if (userError || !userData.user)
          throw new Error("Please reconnect to your room.");
        if (!active) return;
        setCurrentUserId(userData.user.id);
        const { data: participant, error: participantError } = await supabase
          .from("participants")
          .select("id")
          .eq("room_id", roomId)
          .eq("user_id", userData.user.id)
          .single();
        if (participantError || !participant)
          throw new Error("You're not a participant in this room.");
        if (!active) return;
        setCurrentParticipantId(participant.id);
        await refreshGame();
      } catch (err) {
        if (active) setError(getError(err, "Couldn't join the game."));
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

  async function startSession() {
    if (!roomId || !isAdmin || starting || participants.length < 3) return;
    if (!selectedCategories.length) {
      setError("Choose at least one category first.");
      return;
    }
    setStarting(true);
    setError("");
    try {
      const { data: sessionId, error: createError } = await supabase.rpc(
        "create_impostor_session",
        {
          p_room_id: roomId,
          p_round_mode: roundMode,
          p_max_rounds: roundMode === "fixed" ? maxRounds : null,
          p_category_ids: selectedCategories,
          p_difficulty_mode: difficultyMode,
          p_selected_difficulty:
            difficultyMode === "chosen" ? difficulty : null,
          p_impostor_mode: impostorMode,
        },
      );
      if (createError) throw createError;
      const { error: roundError } = await supabase.rpc(
        "start_impostor_session_round",
        { p_session_id: sessionId },
      );
      if (roundError) throw roundError;
      setClueInput("");
      setGuessInput("");
      setSelectedVote("");
      setShowSetup(false);
      await refreshGame();
    } catch (err) {
      setError(getError(err, "Couldn't start the session."));
    } finally {
      setStarting(false);
    }
  }

  async function startNextRound() {
    if (!sessionConfig?.session_id || !isAdmin || starting) return;
    setStarting(true);
    setError("");
    try {
      const { error } = await supabase.rpc("start_impostor_session_round", {
        p_session_id: sessionConfig.session_id,
      });
      if (error) throw error;
      setClueInput("");
      setGuessInput("");
      setSelectedVote("");
      await refreshGame();
    } catch (err) {
      setError(getError(err, "Couldn't start the next round."));
    } finally {
      setStarting(false);
    }
  }

  async function endSession() {
    if (!sessionConfig?.session_id || !isAdmin || adminActionLoading) return;
    setAdminActionLoading(true);
    setError("");
    try {
      const { error } = await supabase.rpc("end_impostor_session", {
        p_session_id: sessionConfig.session_id,
      });
      if (error) throw error;
      await refreshGame();
    } catch (err) {
      setError(getError(err, "Couldn't end the session."));
    } finally {
      setAdminActionLoading(false);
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
    fn: "start_impostor_discussion" | "start_impostor_voting",
  ) {
    if (!round || !isAdmin || adminActionLoading) return;
    setAdminActionLoading(true);
    setError("");
    try {
      const { error } = await supabase.rpc(fn, { p_round_id: round.round_id });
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

  if (loading)
    return (
      <main className="grid min-h-screen place-items-center bg-[#10090d] text-rose-50">
        <div className="text-center">
          <div className="mx-auto mb-5 grid h-14 w-14 animate-pulse place-items-center rounded-2xl border border-rose-700/40 bg-rose-950/40 font-heading text-3xl font-black text-rose-400">
            ?
          </div>
          <p className="font-heading text-sm font-bold">
            Gathering the suspects...
          </p>
        </div>
      </main>
    );
  if (!room)
    return (
      <main className="grid min-h-screen place-items-center bg-[#10090d] px-5 text-center text-rose-50">
        <section className="w-full sm:w-[420px]">
          <p className="font-heading text-6xl font-black text-rose-500">?</p>
          <h1 className="mt-4 font-heading text-2xl font-bold">
            We lost the room.
          </h1>
          <p className="mt-2 text-sm text-rose-200/60">
            {error || "This room couldn't be found."}
          </p>
          <button
            onClick={() => navigate("/")}
            className={`${buttonStyle} mt-6`}
          >
            Back home
          </button>
        </section>
      </main>
    );
  if (room.status === "expired" || room.status === "closed")
    return (
      <main className="grid min-h-screen place-items-center bg-[#10090d] px-5 text-center text-rose-50">
        <section className={`${panelStyle} w-full p-7 sm:w-[420px]`}>
          <p className="text-[10px] font-bold tracking-[.25em] text-rose-400">
            CASE CLOSED
          </p>
          <h1 className="mt-3 font-heading text-2xl font-bold">
            The game is over.
          </h1>
          <button
            onClick={() => navigate("/")}
            className={`${buttonStyle} mx-auto mt-6`}
          >
            Back home
          </button>
        </section>
      </main>
    );

  const toggleCategory = (id: string) =>
    setSelectedCategories((old) =>
      old.includes(id) ? old.filter((x) => x !== id) : [...old, id],
    );
  const clueProgress = roundState?.clue_count ?? 0;
  const totalPlayers = roundState?.total_players ?? participants.length;
  const voteProgress = roundState?.vote_count ?? 0;

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#10090d] text-rose-50 selection:bg-rose-700/50">
      <div className="pointer-events-none absolute -top-48 right-[-8rem] h-[32rem] w-[32rem] rounded-full bg-rose-900/20 blur-[130px]" />
      <div className="pointer-events-none absolute bottom-0 left-[-10rem] h-[28rem] w-[28rem] rounded-full bg-red-950/40 blur-[130px]" />
      <header className="relative z-10 flex h-[72px] items-center justify-between border-b border-rose-950/80 px-5 sm:px-8 lg:px-12">
        <div>
          <button
            onClick={() => navigate("/")}
            className="font-heading text-xl font-black tracking-tight"
          >
            nomin8<span className="text-rose-500">.</span>
          </button>
          <p className="mt-0.5 text-[11px] text-rose-200/45">
            {room.group_name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {round && (
            <span className="rounded-lg border border-rose-900/70 bg-rose-950/40 px-3 py-1.5 text-[10px] font-bold tabular-nums text-rose-200/70">
              ROUND {String(round.round_number).padStart(2, "0")}
            </span>
          )}
          <span className="rounded-lg border border-rose-700/50 bg-rose-950/60 px-3 py-1.5 text-[10px] font-black tracking-[.16em] text-rose-300">
            IMPOSTOR
          </span>
        </div>
      </header>
      <div className="relative z-10 mx-auto px-5 py-7 sm:px-8 lg:px-12">
        <section className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
              <p className="text-[10px] font-black tracking-[.25em] text-rose-400">
                TRUST IS OVERRATED.
              </p>
            </div>
            <h1 className="mt-2 font-heading text-4xl font-black tracking-tight sm:text-5xl">
              Someone's lying<span className="text-rose-500">.</span>
            </h1>
          </div>
          <div className="rounded-xl border border-rose-950 bg-[#1b1016] px-4 py-3">
            <p className="text-[10px] font-bold tracking-widest text-rose-200/40">
              IN THE ROOM
            </p>
            <p className="mt-1 font-heading text-xl font-bold">
              {participants.length}{" "}
              <span className="text-sm font-medium text-rose-100/40">
                suspects
              </span>
            </p>
          </div>
        </section>
        <section className={`${panelStyle} mb-5 p-4 sm:p-5`}>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black tracking-[.2em] text-rose-300/40">
                THE SUSPECTS
              </p>
            </div>
            <span className="rounded-lg bg-[#10090d] px-3 py-1.5 text-xs font-bold text-rose-100/50">
              {participants.length} present
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {participants.map((p, i) => (
              <div
                key={p.id}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${p.id === currentParticipantId ? "border-rose-600/50 bg-rose-950/30" : "border-rose-950 bg-[#10090d]"}`}
              >
                <span
                  className={`grid h-8 w-8 place-items-center rounded-lg text-xs font-black ${avatarColors[i % avatarColors.length]}`}
                >
                  {getInitial(p.display_name)}
                </span>
                <div>
                  <p className="text-xs font-bold">{p.display_name}</p>
                  <p className="text-[9px] font-bold tracking-wider text-rose-300/40">
                    {p.id === currentParticipantId
                      ? "YOU"
                      : p.role === "admin"
                        ? "HOST"
                        : "PLAYER"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-700/40 bg-red-950/30 px-4 py-3 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        {(!round || showSetup) && isAdmin && (
          <section className={`${panelStyle} overflow-hidden p-5 sm:p-8`}>
            <div className="grid gap-8">
              <div>
                <p className="text-[10px] font-black tracking-[.24em] text-rose-400">
                  SESSION SETUP
                </p>
                <h2 className="mt-2 font-heading text-3xl font-black">
                  Build your suspicion.
                </h2>
                <div className="mt-7">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="font-heading text-lg font-bold">
                      01. Choose categories
                    </h3>
                    <span className="text-xs text-rose-300/50">
                      {selectedCategories.length} selected
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {categoryGroups.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleCategory(c.id)}
                        aria-pressed={selectedCategories.includes(c.id)}
                        className={`flex min-h-12 items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition ${selectedCategories.includes(c.id) ? "border-rose-600 bg-rose-950/50 text-rose-100" : "border-rose-950 bg-[#10090d] text-rose-100/65 hover:border-rose-800"}`}
                      >
                        <span>{c.name}</span>
                        <span
                          className={`grid h-5 w-5 place-items-center rounded-md text-[11px] ${selectedCategories.includes(c.id) ? "bg-rose-600 text-white" : "border border-rose-900 text-transparent"}`}
                        >
                          ✓
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-rose-200/35">
                    Mix categories freely. The game chooses from your selection
                    each round.
                  </p>
                </div>
                <div className="mt-7 grid gap-5 sm:grid-cols-2">
                  <div>
                    <h3 className="mb-3 font-heading text-lg font-bold">
                      02. Difficulty
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setDifficultyMode("random")}
                        className={`rounded-lg border px-3 py-2 text-xs font-bold ${difficultyMode === "random" ? "border-rose-600 bg-rose-950/50 text-rose-200" : "border-rose-950 text-rose-100/50"}`}
                      >
                        Surprise me
                      </button>
                      <button
                        onClick={() => setDifficultyMode("chosen")}
                        className={`rounded-lg border px-3 py-2 text-xs font-bold ${difficultyMode === "chosen" ? "border-rose-600 bg-rose-950/50 text-rose-200" : "border-rose-950 text-rose-100/50"}`}
                      >
                        Choose
                      </button>
                    </div>
                    {difficultyMode === "chosen" && (
                      <div className="mt-2 flex gap-2">
                        {["easy", "medium", "hard"].map((d) => (
                          <button
                            key={d}
                            onClick={() => setDifficulty(d)}
                            className={`flex-1 rounded-lg border px-2 py-2 text-xs font-bold capitalize ${difficulty === d ? "border-rose-600 bg-rose-950/50 text-rose-200" : "border-rose-950 text-rose-100/50"}`}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <h3 className="mb-3 font-heading text-lg font-bold">
                      03. Game mode
                    </h3>
                    <div className="grid gap-2">
                      <button
                        onClick={() => setImpostorMode("undercover")}
                        className={`rounded-xl border p-3 text-left ${impostorMode === "undercover" ? "border-rose-600 bg-rose-950/50" : "border-rose-950 bg-[#10090d]"}`}
                      >
                        <p className="text-sm font-bold">Undercover</p>
                        <p className="mt-1 text-[11px] text-rose-100/45">
                          The impostor gets a similar but different word.
                        </p>
                      </button>
                      <button
                        onClick={() => setImpostorMode("no_clue")}
                        className={`rounded-xl border p-3 text-left ${impostorMode === "no_clue" ? "border-rose-600 bg-rose-950/50" : "border-rose-950 bg-[#10090d]"}`}
                      >
                        <p className="text-sm font-bold">No clue</p>
                        <p className="mt-1 text-[11px] text-rose-100/45">
                          The impostor receives no word at all.
                        </p>
                      </button>
                    </div>
                  </div>
                </div>
                <div className="mt-7">
                  <h3 className="mb-3 font-heading text-lg font-bold">
                    04. Session length
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      onClick={() => setRoundMode("fixed")}
                      className={`rounded-xl border p-4 text-left ${roundMode === "fixed" ? "border-rose-600 bg-rose-950/50" : "border-rose-950 bg-[#10090d]"}`}
                    >
                      <p className="text-sm font-bold">Fixed rounds</p>
                      <p className="mt-1 text-[11px] text-rose-100/45">
                        Set a finish line.
                      </p>
                    </button>
                    <button
                      onClick={() => setRoundMode("continuous")}
                      className={`rounded-xl border p-4 text-left ${roundMode === "continuous" ? "border-rose-600 bg-rose-950/50" : "border-rose-950 bg-[#10090d]"}`}
                    >
                      <p className="text-sm font-bold">Continuous</p>
                      <p className="mt-1 text-[11px] text-rose-100/45">
                        Keep going until the host ends it.
                      </p>
                    </button>
                  </div>
                  {roundMode === "fixed" && (
                    <div className="mt-3 flex items-center gap-3">
                      <label
                        htmlFor="round-count"
                        className="text-xs text-rose-100/55"
                      >
                        Number of rounds
                      </label>
                      <input
                        id="round-count"
                        type="number"
                        min={1}
                        max={50}
                        value={maxRounds}
                        onChange={(e) =>
                          setMaxRounds(
                            Math.max(
                              1,
                              Math.min(50, Number(e.target.value) || 1),
                            ),
                          )
                        }
                        className="w-24 rounded-lg border border-rose-950 bg-[#10090d] px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                </div>
                <button
                  onClick={startSession}
                  disabled={
                    starting ||
                    participants.length < 3 ||
                    !selectedCategories.length
                  }
                  className={`${buttonStyle} mt-7 w-full sm:w-auto sm:px-8`}
                >
                  {starting ? "Starting..." : "Start session"}
                  <span>↗</span>
                </button>
                {participants.length < 3 && (
                  <p className="mt-3 text-xs text-rose-300/50">
                    At least 3 participants are needed.
                  </p>
                )}
              </div>
            </div>
          </section>
        )}
        {(!round || showSetup) && !isAdmin && (
          <section className={`${panelStyle} p-6 text-center sm:p-8`}>
            <p className="text-[10px] font-black tracking-[.2em] text-rose-400">
              IMPOSTOR
            </p>
            <h2 className="mt-3 font-heading text-2xl font-black">
              Waiting for the host.
            </h2>
            <p className="mt-2 text-sm text-rose-100/45">
              The game will appear here when it starts.
            </p>
          </section>
        )}

        {round && roundState && (
          <div
            className={
              phase === "revealed"
                ? "mx-auto"
                : "grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,.7fr)]"
            }
          >
            <section className={`${panelStyle} min-w-0 p-4 sm:p-6`}>
              <div className="rounded-2xl border border-rose-700/40 bg-gradient-to-br from-rose-950/70 to-[#160d12] p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[10px] font-black tracking-[.2em] text-rose-300">
                    YOUR PRIVATE ROLE
                  </p>
                  <span className="rounded-lg border border-rose-800/60 px-2.5 py-1 text-[10px] font-bold text-rose-200/60">
                    {round.impostor_mode === "no_clue"
                      ? "NO CLUE"
                      : "UNDERCOVER"}
                  </span>
                </div>
                {secret ? (
                  <>
                    <h2 className="mt-3 font-heading text-3xl font-black sm:text-4xl">
                      {secret.secret_word ??
                        (secret.is_impostor ? "NO WORD FOR YOU" : "Loading...")}
                    </h2>
                    <p className="mt-2 text-sm text-rose-100/55">
                      {secret.is_impostor
                        ? round.impostor_mode === "no_clue"
                          ? "You have no word. Listen carefully and blend in."
                          : "You have the undercover word. Keep your cool."
                        : "This is the group's word. Give one clue without saying it."}
                    </p>
                    <p className="mt-3 text-[10px] font-black tracking-widest text-rose-400">
                      {secret.is_impostor
                        ? "YOU ARE AN IMPOSTOR"
                        : "YOU ARE IN THE GROUP"}
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-rose-100/50">
                    Your private word is loading...
                  </p>
                )}
              </div>
              <div className="mt-6 grid grid-cols-3 gap-1 sm:grid-cols-6">
                {phases.map((item, i) => (
                  <div
                    key={item.id}
                    className={`rounded-lg px-1 py-2 text-center ${i === phaseIndex ? "bg-rose-800/40 text-rose-200" : i < phaseIndex ? "text-rose-300/50" : "text-rose-100/25"}`}
                  >
                    <p className="text-[9px] font-black">{item.number}</p>
                    <p className="mt-1 text-[10px] font-bold">{item.label}</p>
                  </div>
                ))}
              </div>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${round.round_id}-${phase}`}
                  initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: reducedMotion ? 0 : 0.22 }}
                  className="mt-7"
                >
                  {phase === "clues" && (
                    <>
                      <p className="text-[10px] font-black tracking-[.2em] text-rose-400">
                        01 / CLUE TURN
                      </p>
                      <div className="mt-4 rounded-2xl border border-rose-800/50 bg-[#10090d] p-5">
                        <p className="text-xs font-bold uppercase tracking-widest text-rose-300/60">
                          Now speaking
                        </p>
                        <h2 className="mt-2 font-heading text-3xl font-black">
                          {clueTurn?.current_display_name ?? "Loading turn..."}
                        </h2>
                        <p className="mt-2 text-xs text-rose-100/45">
                          Turn {clueTurn?.turn_number ?? clueProgress + 1} of{" "}
                          {totalPlayers}
                        </p>
                        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-rose-950">
                          <div
                            className="h-full rounded-full bg-rose-500 transition-all"
                            style={{
                              width: `${getProgress(clueProgress, totalPlayers)}%`,
                            }}
                          />
                        </div>
                      </div>
                      {roundState.my_clue_submitted ? (
                        <p className="mt-5 rounded-xl border border-emerald-800/50 bg-emerald-950/20 p-4 text-sm font-bold text-emerald-300">
                          Your clue is in. Listen to the others.
                        </p>
                      ) : clueTurn?.is_my_turn ? (
                        <div className="mt-5">
                          <p className="mb-3 text-sm font-bold text-rose-200">
                            You're up. Give one clue.
                          </p>
                          <textarea
                            value={clueInput}
                            onChange={(e) => setClueInput(e.target.value)}
                            maxLength={120}
                            rows={2}
                            placeholder="Your clue..."
                            className={`${inputStyle} resize-none`}
                          />
                          <div className="mt-3 flex items-center justify-between">
                            <span className="text-[10px] text-rose-100/30">
                              {clueInput.length}/120
                            </span>
                            <button
                              onClick={submitClue}
                              disabled={!clueInput.trim() || submitting}
                              className={buttonStyle}
                            >
                              {submitting ? "Sending..." : "Submit clue ↗"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-5 rounded-xl border border-rose-950 bg-[#10090d] p-4 text-sm font-semibold text-rose-100/65">
                          Listen up. It's not your turn yet.
                        </p>
                      )}
                    </>
                  )}
                  {phase === "discussion" && (
                    <>
                      <p className="text-[10px] font-black tracking-[.2em] text-rose-400">
                        02 / THE DISCUSSION
                      </p>
                      <h2 className="mt-2 font-heading text-2xl font-black">
                        Interesting. Very interesting.
                      </h2>
                      <div className="mt-5 space-y-2">
                        {clues.map((c, i) => (
                          <div
                            key={c.participant_id}
                            className="flex gap-3 rounded-xl border border-rose-950 bg-[#10090d] p-3"
                          >
                            <span
                              className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-xs font-black ${avatarColors[i % avatarColors.length]}`}
                            >
                              {getInitial(c.display_name)}
                            </span>
                            <div>
                              <p className="text-xs font-bold text-rose-300">
                                {c.display_name}
                              </p>
                              <p className="mt-1 break-words text-sm">
                                {c.clue_text}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                      {isAdmin && (
                        <button
                          onClick={() =>
                            adminPhaseAction("start_impostor_voting")
                          }
                          disabled={adminActionLoading}
                          className={`${buttonStyle} mt-5 w-full`}
                        >
                          Open the vote →
                        </button>
                      )}
                    </>
                  )}
                  {(phase === "voting" || phase === "revote") && (
                    <>
                      <p className="text-[10px] font-black tracking-[.2em] text-rose-400">
                        {phase === "revote"
                          ? "04 / THE REVOTE"
                          : "03 / THE ACCUSATION"}
                      </p>
                      <h2 className="mt-2 font-heading text-2xl font-black">
                        {phase === "revote"
                          ? "It's a tie. Again?"
                          : "Point fingers."}
                      </h2>
                      {!roundState.my_vote_submitted ? (
                        <>
                          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {(phase === "revote"
                              ? players.filter((p) =>
                                  revoteCandidates.some(
                                    (candidate) =>
                                      candidate.participant_id === p.id,
                                  ),
                                )
                              : players
                            )
                              .filter((p) => p.id !== currentParticipantId)
                              .map((p, i) => (
                                <button
                                  key={p.id}
                                  onClick={() => setSelectedVote(p.id)}
                                  className={`rounded-xl border p-3 text-center ${selectedVote === p.id ? "border-rose-500 bg-rose-950/60" : "border-rose-950 bg-[#10090d]"}`}
                                >
                                  <span
                                    className={`mx-auto grid h-10 w-10 place-items-center rounded-xl text-sm font-black ${avatarColors[i % avatarColors.length]}`}
                                  >
                                    {getInitial(p.display_name)}
                                  </span>
                                  <p className="mt-2 truncate text-xs font-bold">
                                    {p.display_name}
                                  </p>
                                  <p className="mt-1 text-[10px] text-rose-100/35">
                                    {selectedVote === p.id
                                      ? "Selected"
                                      : "Accuse?"}
                                  </p>
                                </button>
                              ))}
                          </div>
                          <button
                            onClick={castVote}
                            disabled={!selectedVote || submitting}
                            className={`${buttonStyle} mt-4 w-full`}
                          >
                            {submitting ? "Casting..." : "Lock in my vote ↗"}
                          </button>
                        </>
                      ) : (
                        <p className="mt-5 rounded-xl border border-emerald-800/50 bg-emerald-950/20 p-4 text-sm font-bold text-emerald-300">
                          Vote submitted. Waiting for the others.
                        </p>
                      )}
                    </>
                  )}
                  {phase === "guessing" && (
                    <>
                      {secret?.is_impostor ? (
                        <>
                          <p className="text-[10px] font-black tracking-[.2em] text-rose-400">
                            05 / ONE LAST CHANCE
                          </p>
                          <h2 className="mt-2 font-heading text-2xl font-black">
                            Guess the group's word.
                          </h2>
                          <input
                            value={guessInput}
                            onChange={(e) => setGuessInput(e.target.value)}
                            maxLength={80}
                            placeholder="Their word was..."
                            className={`${inputStyle} mt-5`}
                          />
                          <button
                            onClick={submitGuess}
                            disabled={!guessInput.trim() || submitting}
                            className={`${buttonStyle} mt-3 w-full`}
                          >
                            {submitting
                              ? "Submitting..."
                              : "Make the final guess ↗"}
                          </button>
                        </>
                      ) : (
                        <div className="rounded-xl border border-rose-800/50 bg-rose-950/30 p-5">
                          <p className="text-[10px] font-black tracking-widest text-rose-300">
                            THE FINAL GUESS
                          </p>
                          <h2 className="mt-2 font-heading text-2xl font-black">
                            The impostor has one chance.
                          </h2>
                          <p className="mt-2 text-sm text-rose-100/50">
                            The accused impostor is trying to guess the group's
                            word.
                          </p>
                        </div>
                      )}
                    </>
                  )}
                  {phase === "revealed" && (
                    <>
                      {!results ? (
                        <p className="text-sm text-rose-100/50">
                          Revealing the truth...
                        </p>
                      ) : (
                        <>
                          <p className="text-[10px] font-black tracking-[.2em] text-rose-400">
                            06 / THE REVEAL
                          </p>
                          <h2 className="mt-2 font-heading text-3xl font-black">
                            The truth is out.
                          </h2>
                          <div className="mt-5 grid gap-3 sm:grid-cols-2">
                            <div className="rounded-xl border border-emerald-900/60 bg-emerald-950/20 p-4">
                              <p className="text-[10px] font-black tracking-widest text-emerald-300/70">
                                GROUP WORD
                              </p>
                              <p className="mt-2 font-heading text-xl font-black">
                                {results.group_word}
                              </p>
                            </div>
                            <div className="rounded-xl border border-rose-800/60 bg-rose-950/30 p-4">
                              <p className="text-[10px] font-black tracking-widest text-rose-300/70">
                                IMPOSTOR WORD
                              </p>
                              <p className="mt-2 font-heading text-xl font-black">
                                {results.impostor_word}
                              </p>
                            </div>
                          </div>
                          <div className="mt-3 rounded-xl border border-rose-950 bg-[#10090d] p-4">
                            <p className="text-xs text-rose-100/45">
                              {(
                                results.impostor_names ?? [
                                  results.impostor_name,
                                ]
                              )
                                .filter(Boolean)
                                .join(", ")}{" "}
                              {results.impostor_count &&
                              results.impostor_count > 1
                                ? "were the impostors"
                                : "was the impostor"}
                              .
                            </p>
                            <h3 className="mt-2 font-heading text-xl font-black">
                              {results.impostor_won
                                ? "The impostor(s) got away with it."
                                : "The group caught them."}
                            </h3>
                            <p className="mt-1 text-xs text-rose-100/45">
                              {results.impostor_guess
                                ? `Final guess: ${results.impostor_guess}`
                                : "No final guess recorded."}
                            </p>
                          </div>
                          <div className="mt-5">
                            <p className="mb-2 text-[10px] font-black tracking-widest text-rose-200/40">
                              VOTE TOTALS
                            </p>
                            {(results.vote_totals ?? []).map((v, i) => (
                              <div
                                key={`${v.participant}-${i}`}
                                className="flex justify-between border-b border-rose-950 py-2 text-sm"
                              >
                                <span>{v.participant}</span>
                                <span className="font-bold text-rose-300">
                                  {v.votes} votes
                                </span>
                              </div>
                            ))}
                          </div>
                          {sessionConfig?.status === "finished" &&
                            sessionSummary && (
                              <div className="mt-6 rounded-2xl border border-rose-700/40 bg-gradient-to-br from-rose-950/50 to-[#10090d] p-5">
                                <p className="text-[10px] font-black tracking-[.22em] text-rose-300">
                                  SESSION COMPLETE
                                </p>
                                <h3 className="mt-2 font-heading text-2xl font-black">
                                  What a suspicious group.
                                </h3>
                                <div className="mt-4 grid grid-cols-3 gap-2">
                                  <div className="rounded-xl bg-[#10090d]/80 p-3">
                                    <p className="text-[9px] font-bold uppercase tracking-wider text-rose-100/40">
                                      Rounds
                                    </p>
                                    <p className="mt-1 font-heading text-2xl font-black">
                                      {sessionSummary.rounds_played}
                                    </p>
                                  </div>
                                  <div className="rounded-xl bg-[#10090d]/80 p-3">
                                    <p className="text-[9px] font-bold uppercase tracking-wider text-rose-300/60">
                                      Impostor wins
                                    </p>
                                    <p className="mt-1 font-heading text-2xl font-black text-rose-300">
                                      {sessionSummary.impostor_wins}
                                    </p>
                                  </div>
                                  <div className="rounded-xl bg-[#10090d]/80 p-3">
                                    <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-300/60">
                                      Group wins
                                    </p>
                                    <p className="mt-1 font-heading text-2xl font-black text-emerald-300">
                                      {sessionSummary.group_wins}
                                    </p>
                                  </div>
                                </div>
                                <div className="mt-5">
                                  <p className="mb-2 text-[10px] font-black tracking-widest text-rose-100/40">
                                    THE SESSION RECAP
                                  </p>
                                  <div className="space-y-2">
                                    {sessionSummary.rounds.map((item) => (
                                      <div
                                        key={item.round_number}
                                        className="flex items-center justify-between gap-3 rounded-xl border border-rose-950 bg-[#10090d]/80 px-3 py-3"
                                      >
                                        <div className="min-w-0">
                                          <p className="text-[10px] font-black tracking-wider text-rose-300/60">
                                            ROUND{" "}
                                            {String(item.round_number).padStart(
                                              2,
                                              "0",
                                            )}
                                          </p>
                                          <p className="mt-1 truncate text-sm font-bold">
                                            {item.impostor_names.join(", ") ||
                                              "Unknown"}
                                          </p>
                                          <p className="mt-0.5 text-[10px] text-rose-100/40">
                                            {item.group_word} /{" "}
                                            {item.impostor_word}
                                          </p>
                                        </div>
                                        <span
                                          className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[10px] font-black ${item.impostor_won ? "bg-rose-950 text-rose-300" : "bg-emerald-950 text-emerald-300"}`}
                                        >
                                          {item.impostor_won
                                            ? "IMPOSTOR WIN"
                                            : "GROUP WIN"}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            )}
                          {isAdmin && (
                            <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                              <button
                                onClick={startNextRound}
                                disabled={
                                  starting || sessionConfig?.status !== "active"
                                }
                                className={`${buttonStyle} flex-1`}
                              >
                                {starting
                                  ? "Preparing..."
                                  : isFinalFixedRound
                                    ? "Finish session ↗"
                                    : "Next round ↗"}
                              </button>
                              {sessionConfig?.round_mode === "continuous" &&
                                sessionConfig.status === "active" && (
                                  <button
                                    onClick={endSession}
                                    disabled={adminActionLoading}
                                    className="min-h-11 rounded-xl border border-rose-800 px-5 text-sm font-bold text-rose-300 hover:bg-rose-950/40"
                                  >
                                    End session
                                  </button>
                                )}
                              {sessionConfig?.status === "finished" && (
                                <button
                                  onClick={() => setShowSetup(true)}
                                  className="min-h-11 rounded-xl border border-rose-700 px-5 text-sm font-bold text-rose-200 hover:bg-rose-950/40"
                                >
                                  New session
                                </button>
                              )}
                            </div>
                          )}
                          {!isAdmin && (
                            <p className="mt-5 text-xs text-rose-100/40">
                              Waiting for the host to start the next round.
                            </p>
                          )}
                        </>
                      )}
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </section>
            {phase !== "revealed" && (
              <aside className="grid gap-4">
                <section className={`${panelStyle} p-5`}>
                  <p className="text-[10px] font-black tracking-[.2em] text-rose-200/40">
                    ROUND STATUS
                  </p>
                  <h3 className="mt-3 font-heading text-xl font-black">
                    {phase === "clues"
                      ? "Collecting clues"
                      : phase === "discussion"
                        ? "Read the room"
                        : phase === "voting"
                          ? "Accusations open"
                          : phase === "revote"
                            ? "Breaking the tie"
                            : phase === "guessing"
                              ? "Final chance"
                              : "Case closed"}
                  </h3>
                  <div className="mt-5 space-y-4">
                    <div>
                      <div className="mb-2 flex justify-between text-xs">
                        <span className="text-rose-100/45">Clues</span>
                        <b>
                          {clueProgress}/{totalPlayers}
                        </b>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-rose-950">
                        <div
                          className="h-full rounded-full bg-rose-500 transition-all"
                          style={{
                            width: `${getProgress(clueProgress, totalPlayers)}%`,
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="mb-2 flex justify-between text-xs">
                        <span className="text-rose-100/45">Votes</span>
                        <b>
                          {voteProgress}/{totalPlayers}
                        </b>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-rose-950">
                        <div
                          className="h-full rounded-full bg-orange-500 transition-all"
                          style={{
                            width: `${getProgress(voteProgress, totalPlayers)}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </section>
                <section className={`${panelStyle} p-5`}>
                  <p className="text-[10px] font-black tracking-[.2em] text-rose-200/40">
                    YOUR STATUS
                  </p>
                  {secret ? (
                    <>
                      <p
                        className={`mt-3 inline-flex rounded-lg px-3 py-2 text-xs font-bold ${secret.is_impostor ? "bg-rose-950 text-rose-300" : "bg-emerald-950/50 text-emerald-300"}`}
                      >
                        {secret.is_impostor
                          ? "You're an impostor"
                          : "You're in the group"}
                      </p>
                      <p className="mt-3 text-xs leading-relaxed text-rose-100/45">
                        {phase === "clues"
                          ? roundState.my_clue_submitted
                            ? "Your clue is locked."
                            : "Submit your one clue."
                          : phase === "discussion"
                            ? "Listen carefully. Somebody is improvising."
                            : phase === "voting" || phase === "revote"
                              ? roundState.my_vote_submitted
                                ? "Your vote is locked."
                                : "You still need to vote."
                              : phase === "guessing"
                                ? "The final guess is underway."
                                : "The truth has been revealed."}
                      </p>
                    </>
                  ) : (
                    <p className="mt-3 text-xs text-rose-100/45">
                      Private role unavailable.
                    </p>
                  )}
                </section>
                {isAdmin && (
                  <section className={`${panelStyle} p-5`}>
                    <p className="text-[10px] font-black tracking-[.2em] text-rose-300">
                      HOST CONTROLS
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-rose-100/45">
                      You play like everyone else, but you still control when
                      discussion and voting begin.
                    </p>
                    {phase === "clues" && (
                      <button
                        onClick={() =>
                          adminPhaseAction("start_impostor_discussion")
                        }
                        disabled={
                          adminActionLoading || clueProgress !== totalPlayers
                        }
                        className={`${buttonStyle} mt-4 w-full`}
                      >
                        {clueProgress === totalPlayers
                          ? "Start discussion"
                          : "Waiting for clues"}
                      </button>
                    )}
                    {phase === "discussion" && (
                      <button
                        onClick={() =>
                          adminPhaseAction("start_impostor_voting")
                        }
                        disabled={adminActionLoading}
                        className={`${buttonStyle} mt-4 w-full`}
                      >
                        Start voting
                      </button>
                    )}
                  </section>
                )}
                <section className="rounded-2xl border border-dashed border-rose-950 p-5">
                  <p className="text-[10px] font-black tracking-[.2em] text-rose-200/35">
                    UNREQUESTED ADVICE
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-rose-100/45">
                    {phase === "clues"
                      ? "Being suspiciously quiet is also suspicious."
                      : phase === "discussion"
                        ? "The loudest person isn't always the liar."
                        : phase === "voting" || phase === "revote"
                          ? "Confidence is not evidence."
                          : phase === "guessing"
                            ? "Sometimes the obvious answer is obvious."
                            : "Friendships remain under investigation."}
                  </p>
                </section>
              </aside>
            )}
          </div>
        )}
        <div className="mt-8 opacity-60">
          <Footer />
        </div>
      </div>
    </main>
  );
}

export default ImpostorGame;
