import { useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Input from "../components/Input";
import Dropdown from "../components/Dropdown";

import { supabase, ensureAuthenticated } from "../lib/supabase";

function CreateRoom() {
  const navigate = useNavigate();
  const location = useLocation();

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const previousGame = location.state as {
    groupName?: string;
    displayName?: string;
    participantLimit?: number;
    questionCount?: number;
  } | null;

  const [groupName, setGroupName] = useState(previousGame?.groupName ?? "");
  const [displayName, setDisplayName] = useState(
    previousGame?.displayName ?? "",
  );

  const [participantLimit, setParticipantLimit] = useState(
    previousGame?.participantLimit ?? 3,
  );

  const [questionCount, setQuestionCount] = useState(
    previousGame?.questionCount ?? 20,
  );

  async function handleCreateRoom(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage("");

    if (groupName.trim().length < 2 || displayName.trim().length < 2) {
      setErrorMessage("Both names must contain at least 2 characters.");
      return;
    }

    try {
      setLoading(true);

      await ensureAuthenticated();

      const { data, error } = await supabase.rpc("create_room", {
        p_group_name: groupName.trim(),
        p_display_name: displayName.trim(),
        p_participant_limit: participantLimit,
        p_question_count: questionCount,
      });

      if (error) throw error;

      const room = Array.isArray(data) ? data[0] : data;

      if (!room?.room_id || !room?.room_code) {
        throw new Error("Room creation returned an unexpected response.");
      }

      navigate(`/room/${room.room_id}/invite`, {
        state: {
          roomCode: room.room_code,
          groupName: groupName.trim(),
          participantLimit,
          questionCount,
        },
      });
    } catch (error) {
      console.error("Room creation failed:", error);

      if (error && typeof error === "object") {
        console.table({
          message: "message" in error ? error.message : "Unknown",
          code: "code" in error ? error.code : "N/A",
          details: "details" in error ? error.details : "N/A",
          hint: "hint" in error ? error.hint : "N/A",
          status: "status" in error ? error.status : "N/A",
        });
      }

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg">
      {/* Background decoration */}
      <div className="pointer-events-none absolute -left-40 top-40 h-100 w-100 rounded-full bg-primary/10 blur-[120px]" />
      <div className="pointer-events-none absolute -right-40 bottom-0 h-100 w-100 rounded-full bg-primary/10 blur-[120px]" />

      <Header
        rightContent={
          <Link
            to="/"
            className="rounded-full border border-border px-4 py-2 text-xs font-semibold text-text-muted transition-all hover:border-primary/50 hover:text-text sm:text-sm"
          >
            ← Back home
          </Link>
        }
      />

      <main className="relative z-10 flex flex-1 flex-col justify-center px-5 py-14 sm:px-8 lg:px-12 xl:px-16 2xl:px-20">
        <section className="grid w-full items-center gap-14 lg:grid-cols-[1fr_0.85fr] xl:gap-24">
          {/* Intro */}
          <div className="relative">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-4 py-2">
              <span className="h-2 w-2 rounded-full bg-primary-light" />
              <span className="text-[10px] font-bold tracking-[0.18em] text-primary-light sm:text-xs">
                LET'S GET THIS STARTED
              </span>
            </div>

            <h1 className="mt-8 font-heading text-[clamp(3rem,6vw,6.5rem)] font-bold leading-[0.98] tracking-[-0.06em] text-text">
              Bring your
              <br />
              people
              <br />
              <span className="text-primary">together.</span>
            </h1>

            <p className="mt-7 text-base leading-8 text-text-muted sm:text-lg">
              One room. Your favourite people. Questionable decisions. Set
              things up and let the allegations begin.
            </p>

            {/* Decorative details */}
            <div className="mt-12 flex flex-wrap items-center gap-3">
              <div className="rounded-xl border border-border bg-surface/70 px-4 py-3">
                <p className="text-[9px] font-bold tracking-widest text-text-subtle">
                  THE PLAN
                </p>
                <p className="mt-1 font-heading text-sm font-bold text-text">
                  Invite. Vote. Reveal.
                </p>
              </div>

              <div className="-rotate-3 rounded-xl bg-accent px-4 py-3 shadow-lg">
                <p className="font-heading text-sm font-bold text-bg">
                  NO ESCAPE.
                </p>
                <p className="text-[9px] font-semibold tracking-widest text-bg/70">
                  JUST FRIENDS.
                </p>
              </div>
            </div>
          </div>

          {/* Form */}
          <div className="relative w-full">
            <div className="absolute -right-3 -top-4 z-20 rotate-6 rounded-lg bg-primary px-4 py-2 shadow-xl sm:-right-5">
              <span className="font-heading text-xs font-bold text-white">
                YOUR ROOM. YOUR RULES.
              </span>
            </div>

            <div className="rounded-3xl border border-border bg-surface/95 p-5 shadow-2xl shadow-black/30 sm:p-8 lg:p-9">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold tracking-[0.2em] text-primary-light">
                    STEP 01 — THE SETUP
                  </p>

                  <h2 className="mt-3 font-heading text-2xl font-bold text-text sm:text-3xl">
                    Room details<span className="text-primary">.</span>
                  </h2>

                  <p className="mt-2 text-sm leading-6 text-text-muted">
                    Give your group a name and decide who's getting invited.
                  </p>
                </div>

                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 font-heading text-lg font-bold text-primary-light">
                  01
                </div>
              </div>

              <form onSubmit={handleCreateRoom}>
                <div className="mt-8 flex flex-col gap-6">
                  <Input
                    label="Group Name"
                    placeholder="e.g. The Usual Suspects"
                    type="text"
                    name="groupName"
                    value={groupName}
                    onChange={setGroupName}
                  />

                  <Input
                    label="Your Display Name"
                    placeholder="What should your friends call you?"
                    type="text"
                    name="displayName"
                    value={displayName}
                    onChange={setDisplayName}
                  />

                  {/* Participant limit */}
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-semibold text-text-muted sm:text-sm">
                      Maximum participants
                    </label>

                    <Dropdown
                      options={Array.from({ length: 19 }, (_, i) => i + 2)}
                      defaultValue={participantLimit}
                      label="Maximum participants"
                      onChange={setParticipantLimit}
                    />

                    <p className="text-xs leading-5 text-text-subtle">
                      Includes you as the room admin. Choose between 2 and 20
                      people.
                    </p>
                  </div>

                  {/* Question count */}
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-semibold text-text-muted sm:text-sm">
                      Number of questions
                    </label>

                    <Dropdown
                      options={[10, 20, 30, 40]}
                      defaultValue={questionCount}
                      label="Number of questions"
                      optionLabel="questions"
                      onChange={setQuestionCount}
                    />
                    <Dropdown
                      options={[10, 20, 30, 40]}
                      defaultValue={questionCount}
                      label="Number of questions"
                      optionLabel="questions"
                      onChange={setQuestionCount}
                    />

                    <p className="text-xs leading-5 text-text-subtle">
                      Choose how long the chaos lasts. Questions are randomly
                      selected across all 10 categories.
                    </p>
                  </div>

                  {/* Error message */}
                  {errorMessage && (
                    <p
                      role="alert"
                      className="rounded-xl border border-error/20 bg-error/10 p-3 text-sm text-error"
                    >
                      {errorMessage}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="group flex h-14 w-full items-center justify-center gap-3 rounded-xl bg-primary-hover px-6 text-sm font-bold text-white shadow-lg shadow-primary/20 transition-all duration-200 hover:-translate-y-1 hover:bg-primary hover:shadow-primary/40 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? "Creating your room..." : "Create your room"}

                    {!loading && (
                      <span className="transition-transform group-hover:translate-x-1 group-hover:-translate-y-1">
                        ↗
                      </span>
                    )}
                  </button>

                  <p className="text-center text-[11px] text-text-subtle">
                    Your group is one step away from chaos.
                  </p>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}

export default CreateRoom;
