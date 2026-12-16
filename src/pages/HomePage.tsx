import Dot from "../assets/Dot.svg";
import Circle from "../assets/Circle.svg";
import Footer from "../components/Footer";
import Header from "../components/Header";

function HomePage() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <Header />

      <img
        src={Circle}
        alt="Circle"
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-125 sm:w-187.5 lg:w-225 opacity-50 pointer-events-none"
      />
      <main className="pt-15 items-center flex flex-col justify-center ">
        <h3 className="text-primary-light px-6 py-1 w-fit font-semibold rounded-full font-body bg-surface-hover items-center justify-center flex text-xs">
          <img src={Dot} alt="Dot" className="mr-2" /> A LITTLE CHAOS. A LOT OF
          OPINIONS.
        </h3>

        <h1 className="mt-10 mx-5 text-4xl sm:text-5xl lg:text-6xl font-bold text-text font-heading items-center justify-center text-center">
          Who's most likely to<span className="text-primary">...?</span>
        </h1>

        <h2 className="mt-8 px-6 text-sm md:text-base text-text-muted">
          Find out what your friends really think. One question at a time.
        </h2>

        <div className="flex flex-col sm:flex-row gap-4 mt-10">
          <a href="/create-room">
            <button className="bg-primary-hover hover:bg-primary-light hover:scale-105 transition-all duration-300 text-sm font-body font-bold w-55 h-12 rounded-md text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface">
              Create a room
            </button>
          </a>
          <button className="bg-none border hover:bg-surface-hover hover:scale-105 transition-all duration-300 text-sm font-body font-bold w-55 h-12 rounded-md text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text focus-visible:ring-offset-2 focus-visible:ring-offset-surface">
            Join a room
          </button>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default HomePage;
