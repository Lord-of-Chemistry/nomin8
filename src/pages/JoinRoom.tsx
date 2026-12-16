import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase, ensureAuthenticated } from "../lib/supabase";
import { Link } from "react-router-dom";
import Header from "../components/Header";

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
    <div>
      <Header
        rightContent={
          <Link
            to="/"
            className="text-text-muted font-body text-xs sm:text-sm hover:text-text transition-colors whitespace-nowrap"
          >
            ← Back to Home
          </Link>
        }
      />
      <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
        <div className="lg:w-[80%] w-full bg-surface rounded-xl p-6 sm:p-8">
          {!joined ? (
            <>
              <p className="text-primary-light text-sm font-semibold text-center mt-8">
                {roomCode ? "YOU'VE BEEN INVITED" : "JOIN THE FUN"}
              </p>

              <h2 className="font-heading text-2xl font-bold text-text text-center mt-3">
                Ready to join the chaos?
              </h2>

              <p className="text-text-muted text-sm text-center mt-3">
                Enter your room code and display name.
              </p>

              <form onSubmit={handleJoin} className="mt-8">
                <label className="block text-sm text-text-muted mb-2">
                  Room code
                </label>

                <input
                  type="text"
                  value={enteredRoomCode}
                  onChange={(e) =>
                    setEnteredRoomCode(e.target.value.toUpperCase())
                  }
                  placeholder="e.g. A1B2C3D4"
                  maxLength={8}
                  className="w-full bg-background border border-border rounded-md px-4 py-3 text-text uppercase tracking-widest outline-none focus:border-primary"
                />

                <label className="block text-sm text-text-muted mb-2 mt-5">
                  Your display name
                </label>

                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="What should we call you?"
                  maxLength={24}
                  className="w-full bg-background border border-border rounded-md px-4 py-3 text-text outline-none focus:border-primary"
                />

                {error && <p className="text-red-400 text-sm mt-3">{error}</p>}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-primary hover:bg-primary-light text-text font-medium rounded-md py-3 mt-6 transition-colors disabled:opacity-50"
                >
                  {loading ? "Joining..." : "Join Room →"}
                </button>
              </form>
            </>
          ) : (
            <div className="text-center mt-10">
              <p className="text-primary-light text-sm font-semibold">
                YOU'RE IN!
              </p>

              <h2 className="font-heading text-2xl font-bold text-text mt-3">
                Welcome, {displayName}!
              </h2>

              <p className="text-text-muted mt-3">You've joined {groupName}.</p>

              <button
                onClick={() => navigate(`/room/${roomId}/lobby`)}
                className="w-full bg-primary hover:bg-primary-light text-text rounded-md py-3 mt-8 font-medium"
              >
                Enter Lobby →
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default JoinRoom;
