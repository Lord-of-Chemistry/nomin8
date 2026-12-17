import { useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Input from "../components/Input";
import Dropdown from "../components/Dropdown";

import { supabase, ensureAuthenticated } from "../lib/supabase";

function CreateRoom() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const location = useLocation();

  const previousGame = location.state as {
    groupName?: string;
    displayName?: string;
    participantLimit?: number;
  } | null;

  const [groupName, setGroupName] = useState(previousGame?.groupName ?? "");

  const [displayName, setDisplayName] = useState(
    previousGame?.displayName ?? "",
  );

  const [participantLimit, setParticipantLimit] = useState(
    previousGame?.participantLimit ?? 10,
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

      // Ensure the admin has a Supabase identity
      await ensureAuthenticated();

      // Create the room and its admin participant
      const { data, error } = await supabase.rpc("create_room", {
        p_group_name: groupName.trim(),
        p_display_name: displayName.trim(),
        p_participant_limit: participantLimit,
      });

      if (error) throw error;

      const room = Array.isArray(data) ? data[0] : data;

      if (!room?.room_id || !room?.room_code) {
        throw new Error("Room creation returned an unexpected response.");
      }

      // Move to the invitation page
      navigate(`/room/${room.room_id}/invite`, {
        state: {
          roomCode: room.room_code,
          groupName: groupName.trim(),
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
    <div className="min-h-screen">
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

      <main className="flex flex-col lg:flex-row items-center justify-center gap-10 px-4 py-10 sm:px-6 lg:px-12 max-w-7xl mx-auto pb-0">
        {/* Intro section */}
        <div className="w-full lg:flex-1 text-center lg:text-left">
          <h3 className="text-sm sm:text-base font-bold text-primary-light">
            Create a Room
          </h3>

          <h1 className="mt-3 text-[clamp(2.25rem,5vw,4rem)] leading-[1.1] tracking-tight text-text font-heading font-bold">
            Bring your people together
            <span className="text-primary">.</span>
          </h1>

          <h2 className="mx-auto mt-5 text-sm sm:text-base leading-relaxed text-text-muted lg:mx-0">
            Set up a room and get ready for some questionable opinions.
          </h2>
        </div>

        {/* Form card */}
        <div className="w-full lg:flex-1 bg-surface rounded-xl p-5 sm:p-7">
          <div className="flex flex-col gap-2">
            <h2 className="font-heading text-lg sm:text-xl font-semibold text-text">
              Room Details
            </h2>

            <p className="text-xs sm:text-sm text-text-muted">
              Set up your group before inviting your friends.
            </p>
          </div>

          <form onSubmit={handleCreateRoom}>
            <div className="flex flex-col gap-5 mt-6">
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

              <div className="flex flex-col gap-2">
                <label className="text-xs sm:text-sm font-medium text-text-muted">
                  Maximum Participants
                </label>

                <Dropdown
                  options={Array.from({ length: 19 }, (_, i) => i + 2)}
                  defaultValue={10}
                  label="Maximum participants"
                  onChange={setParticipantLimit}
                />

                <p className="text-xs text-text-subtle">
                  Includes you as the room admin. Choose between 2 and 20
                  people.
                </p>
              </div>

              {errorMessage && (
                <p role="alert" className="text-sm text-red-400">
                  {errorMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-md bg-primary px-4 py-3 text-sm sm:text-base font-body font-medium text-text transition-colors duration-300 hover:bg-primary-light disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading ? "Creating Room..." : "Create Room →"}
              </button>
            </div>
          </form>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default CreateRoom;
