import HomePage from "./pages/HomePage";
import CreateRoom from "./pages/CreateRoom";
import InviteRoom from "./pages/InviteRoom";
import JoinRoom from "./pages/JoinRoom";
import Lobby from "./pages/Lobby";
import Game from "./pages/Game";
import ImpostorGame from "./pages/ImpostorGame";
import GameModeSelection from "./pages/GameModeSelection";

import { Routes, Route } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";

function App() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="relative z-10">
        <Analytics />

        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/create-room" element={<CreateRoom />} />
          <Route path="/room/:roomId/invite" element={<InviteRoom />} />
          <Route path="/join" element={<JoinRoom />} />
          <Route
            path="/room/:roomId/select-game"
            element={<GameModeSelection />}
          />
          <Route path="/join/:roomCode" element={<JoinRoom />} />
          <Route path="/room/:roomId/lobby" element={<Lobby />} />
          <Route path="/room/:roomId/game" element={<Game />} />
          <Route path="/room/:roomId/impostor" element={<ImpostorGame />} />
        </Routes>
      </div>
    </div>
  );
}

export default App;
