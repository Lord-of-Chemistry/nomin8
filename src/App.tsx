import HomePage from "./pages/HomePage";
import CreateRoom from "./pages/CreateRoom";
import InviteRoom from "./pages/InviteRoom"
import { Routes, Route } from "react-router-dom";

function App() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="relative z-10">
        <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/create-room" element={<CreateRoom />} />
        <Route path="/room/:roomId/invite" element={<InviteRoom />} />
      </Routes>
      </div>
    </div>
  );
}

export default App;
