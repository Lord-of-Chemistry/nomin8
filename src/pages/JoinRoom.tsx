
import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { supabase, ensureAuthenticated } from "../lib/supabase";
import Header from "../components/Header";
import Footer from "../components/Footer";

function JoinRoom() {
  const { roomCode } = useParams();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState("");
  const [enteredRoomCode, setEnteredRoomCode] = useState(roomCode ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [joined, setJoined] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [roomId, setRoomId] = useState("");

  useEffect(() => {
    setEnteredRoomCode(roomCode ?? "");
  }, [roomCode]);

  async function handleJoin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const cleanName = displayName.trim();
    const cleanCode = enteredRoomCode.trim().toUpperCase();

    if (cleanName.length < 2 || cleanName.length > 24) {
      setError("Your name must be between 2 and 24 characters.");
      return;
    }

    if (!/^[A-F0-9]{8}$/.test(cleanCode)) {
      setError("Enter a valid 8-character room code.");
      return;
    }

    setLoading(true);

    try {
      await ensureAuthenticated();

      const { data, error: joinError } = await supabase.rpc("join_room", {
        p_room_code: cleanCode,
        p_display_name: cleanName,
      });

      if (joinError) throw joinError;

      const result = Array.isArray(data) ? data[0] : data;

      if (!result) {
        throw new Error("Could not join this room.");
      }

      setRoomId(result.room_id);
      setGroupName(result.group_name);
      setJoined(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg">

      {/* Background decoration */}
      <div className="pointer-events-none absolute -right-40 top-20 h-120 w-120 rounded-full bg-primary/10 blur-[120px]" />
      <div className="pointer-events-none absolute -left-40 bottom-0 h-100 w-100 rounded-full bg-primary/10 blur-[120px]" />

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

      <main className="relative z-10 flex flex-1 items-center px-5 py-16 sm:px-8 lg:px-12 xl:px-16 2xl:px-20">

        <section className="grid w-full items-center gap-14 lg:grid-cols-[1fr_0.85fr] xl:gap-24">

          {/* Left: Introduction */}
          <div className="relative">

            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-4 py-2">
              <span className="h-2 w-2 rounded-full bg-primary-light" />
              <span className="text-[10px] font-bold tracking-[0.18em] text-primary-light sm:text-xs">
                {roomCode ? "YOU'VE BEEN INVITED" : "THE MORE, THE MESSIER"}
              </span>
            </div>

            <h1 className="mt-8 font-heading text-[clamp(3rem,6vw,6.5rem)] font-bold leading-[0.98] tracking-[-0.06em] text-text">
              Your people.
              <br />
              Your opinions.
              <br />
              <span className="text-primary">Your chaos.</span>
            </h1>

            <p className="mt-7 text-base leading-8 text-text-muted sm:text-lg">
              Someone has gathered the group. Now it's your turn
              to find out what everyone really thinks.
            </p>

            <div className="mt-12 flex flex-wrap gap-3">
              <div className="rounded-xl border border-border bg-surface/70 px-4 py-3">
                <p className="text-[9px] font-bold tracking-widest text-text-subtle">
                  THE RULE
                </p>
                <p className="mt-1 font-heading text-sm font-bold text-text">
                  No backing out.
                </p>
              </div>

              <div className="rotate-[-3deg] rounded-xl bg-accent px-4 py-3 shadow-lg">
                <p className="font-heading text-sm font-bold text-bg">
                  GOOD LUCK.
                </p>
                <p className="text-[9px] font-semibold tracking-widest text-bg/70">
                  YOU'LL NEED IT.
                </p>
              </div>
            </div>

          </div>

          {/* Right: Join form / success */}
          <div className="relative w-full">

            <div className="absolute -right-3 -top-4 z-20 rotate-6 rounded-lg bg-primary px-4 py-2 shadow-xl sm:-right-5">
              <span className="font-heading text-xs font-bold text-white">
                {joined ? "MISSION ACCEPTED" : "YOU'RE INVITED"}
              </span>
            </div>

            <div className="rounded-3xl border border-border bg-surface/95 p-5 shadow-2xl shadow-black/30 sm:p-8 lg:p-9">

              {!joined ? (
                <>
                  <div>
                    <p className="text-[10px] font-bold tracking-[0.2em] text-primary-light">
                      STEP 02 — JOIN THE GROUP
                    </p>

                    <h2 className="mt-3 font-heading text-2xl font-bold text-text sm:text-3xl">
                      Get in here<span className="text-primary">.</span>
                    </h2>

                    <p className="mt-2 text-sm leading-6 text-text-muted">
                      Enter your details and prepare for the allegations.
                    </p>
                  </div>

                  <form onSubmit={handleJoin} className="mt-8">
                    <div className="flex flex-col gap-6">

                      <div>
                        <label className="mb-2 block text-xs font-semibold text-text-muted sm:text-sm">
                          Room code
                        </label>

                        <input
                          type="text"
                          value={enteredRoomCode}
                          onChange={(e) =>
                            setEnteredRoomCode(
                              e.target.value.toUpperCase().replace(/[^A-F0-9]/g, "").slice(0, 8)
                            )
                          }
                          placeholder="e.g. A1B2C3D4"
                          maxLength={8}
                          autoComplete="off"
                          spellCheck={false}
                          required
                          className="h-14 w-full rounded-xl border border-border bg-bg px-4 font-heading text-lg font-bold uppercase tracking-[0.2em] text-text outline-none transition-all placeholder:text-text-subtle placeholder:font-normal placeholder:tracking-widest focus:border-primary focus:ring-2 focus:ring-primary/15"
                        />
                      </div>

                      <div>
                        <label className="mb-2 block text-xs font-semibold text-text-muted sm:text-sm">
                          Your display name
                        </label>

                        <input
                          type="text"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="What should we call you?"
                          maxLength={24}
                          autoComplete="nickname"
                          required
                          className="h-14 w-full rounded-xl border border-border bg-bg px-4 text-sm text-text outline-none transition-all placeholder:text-text-subtle focus:border-primary focus:ring-2 focus:ring-primary/15"
                        />
                      </div>

                      {error && (
                        <p
                          role="alert"
                          className="rounded-xl border border-error/20 bg-error/10 p-3 text-sm text-error"
                        >
                          {error}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={loading}
                        className="group flex h-14 w-full items-center justify-center gap-3 rounded-xl bg-primary-hover px-6 text-sm font-bold text-white shadow-lg shadow-primary/20 transition-all duration-200 hover:-translate-y-1 hover:bg-primary hover:shadow-primary/40 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {loading ? "Joining the room..." : "Join the chaos"}

                        {!loading && (
                          <span className="transition-transform group-hover:translate-x-1 group-hover:-translate-y-1">
                            ↗
                          </span>
                        )}
                      </button>

                    </div>
                  </form>

                  <p className="mt-6 text-center text-[11px] text-text-subtle">
                    Your friends are waiting. Probably judging already.
                  </p>
                </>
              ) : (
                <div className="py-8 text-center">

                  <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-accent/15 text-4xl text-accent">
                    ✳
                  </div>

                  <p className="mt-7 text-[10px] font-bold tracking-[0.2em] text-primary-light">
                    YOU'RE OFFICIALLY IN
                  </p>

                  <h2 className="mt-3 font-heading text-3xl font-bold text-text sm:text-4xl">
                    Welcome, {displayName}.
                  </h2>

                  <p className="mt-4 text-sm leading-7 text-text-muted">
                    You've joined{" "}
                    <span className="font-semibold text-text">{groupName}</span>.
                    <br />
                    Let's see what your friends have to say.
                  </p>

                  <button
                    onClick={() => navigate(`/room/${roomId}/lobby`)}
                    className="group mt-9 flex h-14 w-full items-center justify-center gap-3 rounded-xl bg-primary-hover px-6 text-sm font-bold text-white shadow-lg shadow-primary/20 transition-all duration-200 hover:-translate-y-1 hover:bg-primary"
                  >
                    Enter the lobby
                    <span className="transition-transform group-hover:translate-x-1">
                      →
                    </span>
                  </button>

                </div>
              )}

            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

export default JoinRoom;
