
import Dot from "../assets/Dot.svg";
import Circle from "../assets/Circle.svg";
import Footer from "../components/Footer";
import Header from "../components/Header";
import { Link } from "react-router-dom";

const players = [
  { name: "Alex", initials: "A", color: "bg-primary/20 text-primary-light" },
  { name: "Jordan", initials: "J", color: "bg-accent/15 text-accent" },
  { name: "Taylor", initials: "T", color: "bg-pink-500/15 text-pink-300" },
  { name: "Sam", initials: "S", color: "bg-blue-500/15 text-blue-300" },
];

function HomePage() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg">

      {/* Background decoration */}
      <div className="pointer-events-none absolute -right-40 top-20 h-120 w-120 rounded-full bg-primary/10 blur-[120px]" />
      <div className="pointer-events-none absolute -left-40 bottom-20 h-100 w-100 rounded-full bg-primary/10 blur-[120px]" />

      <img
        src={Circle}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute right-[-15%] top-[15%] w-[650px] opacity-[0.08] lg:w-[900px]"
      />

      <Header />

      <main className="relative z-10 flex flex-1 flex-col justify-center px-5 py-16 sm:px-8 lg:px-12 xl:px-16 2xl:px-20">

        {/* Hero */}
        <section className="grid w-full items-center gap-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 xl:gap-20">

          {/* Left: Hero content */}
          <div className="relative z-10">

            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-4 py-2">
              <img src={Dot} alt="" className="h-2 w-2" />
              <span className="text-[10px] font-bold tracking-[0.18em] text-primary-light sm:text-xs">
                A LITTLE CHAOS. A LOT OF OPINIONS.
              </span>
            </div>

            <h1 className="mt-8 font-heading text-[clamp(3.5rem,7vw,7.5rem)] font-bold leading-[0.98] tracking-[-0.065em] text-text">
              Your friends.
              <br />
              Your <span className="text-primary">allegations.</span>
              <br />
              <span className="relative inline-block">
                No defence.
                <span className="absolute -bottom-2 left-0 h-2 w-3/4 -rotate-2 rounded-full bg-accent" />
              </span>
            </h1>

            <p className="mt-9 text-base leading-8 text-text-muted sm:text-lg">
              Think you know your friends? Put it to a vote.
              Find out what everyone really thinks.
              Some friendships may not survive.
            </p>

            <div className="mt-10 flex w-full flex-col gap-4 sm:w-auto sm:flex-row">

              <Link
                to="/create-room"
                className="group flex h-14 items-center justify-center gap-3 rounded-xl bg-primary-hover px-8 text-sm font-bold text-white shadow-lg shadow-primary/20 transition-all duration-200 hover:-translate-y-1 hover:bg-primary hover:shadow-primary/40"
              >
                Create a room
                <span className="transition-transform group-hover:translate-x-1 group-hover:-translate-y-1">
                  ↗
                </span>
              </Link>

              <Link
                to="/join"
                className="flex h-14 items-center justify-center gap-3 rounded-xl border border-border bg-surface/70 px-8 text-sm font-bold text-text transition-all duration-200 hover:-translate-y-1 hover:border-primary/50 hover:bg-surface-hover"
              >
                Join a room
                <span>→</span>
              </Link>

            </div>

            <div className="mt-9 flex items-center gap-3 text-xs text-text-subtle">
              <div className="flex -space-x-2">
                {players.slice(0, 3).map((player) => (
                  <div
                    key={player.name}
                    className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-bg text-[10px] font-bold ${player.color}`}
                  >
                    {player.initials}
                  </div>
                ))}
              </div>
              <span>Made for the group chat that has no chill.</span>
            </div>

          </div>

          {/* Right: Game preview */}
          <div className="relative mx-auto w-full lg:mx-0 lg:ml-auto">

            {/* Floating label */}
            <div className="animate-float absolute -right-2 -top-8 z-20 rounded-xl border border-border bg-surface px-4 py-3 shadow-xl sm:-right-5 sm:-top-10">
              <p className="text-[9px] font-bold tracking-widest text-text-subtle">
                THE GROUP CHAT
              </p>
              <p className="mt-1 text-xs font-bold text-accent">
                IS NOT SAFE.
              </p>
            </div>

            {/* Main game card */}
            <div className="relative rotate-[-1deg] rounded-3xl border border-border bg-surface p-5 shadow-2xl shadow-black/30 transition-transform duration-500 hover:rotate-0 sm:p-7 lg:p-8">

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 rounded-full bg-primary/15 px-3 py-2">
                  <span className="h-2 w-2 rounded-full bg-primary-light" />
                  <span className="text-[10px] font-bold tracking-widest text-primary-light">
                    FRIENDSHIP
                  </span>
                </div>

                <span className="text-xs font-semibold tracking-wider text-text-subtle">
                  01 / 20
                </span>
              </div>

              <div className="mt-9">
                <p className="text-xs font-semibold tracking-widest text-text-subtle">
                  THE QUESTION IS...
                </p>

                <h2 className="mt-4 font-heading text-2xl font-bold leading-tight tracking-tight text-text sm:text-3xl lg:text-4xl">
                  Who is most likely to become famous and forget their friends?
                </h2>
              </div>

              <div className="mt-8 grid grid-cols-2 gap-3">
                {players.map((player, index) => (
                  <div
                    key={player.name}
                    className={`flex items-center gap-3 rounded-xl border border-border bg-bg/60 p-3 transition-all duration-200 hover:-translate-y-1 hover:border-primary/50 sm:p-4 ${
                      index === 1 ? "border-primary/40 bg-primary/5" : ""
                    }`}
                  >
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${player.color}`}>
                      {player.initials}
                    </div>

                    <span className="truncate text-sm font-semibold text-text">
                      {player.name}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-8 flex items-center justify-between border-t border-border pt-5">
                <p className="text-xs text-text-subtle">
                  Everyone votes. Nobody escapes.
                </p>

                <span className="text-lg text-primary-light">✳</span>
              </div>

            </div>

            {/* Floating sticker */}
            <div className="animate-float-reverse absolute -bottom-8 -left-3 z-20 rotate-[-8deg] rounded-xl bg-accent px-4 py-3 shadow-xl sm:-left-8">
              <p className="font-heading text-sm font-bold text-bg">
                NO SNITCHING.
              </p>
              <p className="text-[9px] font-semibold tracking-widest text-bg/70">
                JUST VOTING.
              </p>
            </div>

          </div>
        </section>

        {/* Bottom strip */}
        <section className="mt-28 flex flex-col gap-4 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[10px] font-bold tracking-[0.2em] text-text-subtle">
            FRIENDSHIP TESTING SINCE DAY ONE.
          </p>

          <p className="font-heading text-sm font-semibold text-text-muted">
            Gather your people. Start the chaos.
            <span className="ml-2 text-primary">✳</span>
          </p>
        </section>

      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}

export default HomePage;
