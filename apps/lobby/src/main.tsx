import { render } from "preact";
import games from "../../../games.json";
import { Stats } from "./StatsSection";
import "./lobby.css";

type Game = (typeof games)[number];

const BASE = import.meta.env.BASE_URL;

/** Ready games that this build cannot offer yet, because their server is not up (scripts/build.mjs). */
const NOT_YET: string[] = (import.meta.env.VITE_SOON ?? "").split(",");

function GameCard({ game }: { game: Game }) {
  const ready = game.status === "ready" && !NOT_YET.includes(game.id);
  const body = (
    <>
      <img class="art" src={`${BASE}art/${game.id}.svg`} alt="" width="640" height="360" />
      <div class="info">
        <h2>{game.name}</h2>
        <p>{game.blurb}</p>
        <div class="foot">
          <span class="players">{game.players}</span>
          <span class={ready ? "play" : "soon"}>{ready ? "Play" : "Coming soon"}</span>
        </div>
      </div>
    </>
  );
  // A full page load, not a client route: each game is its own app with its own UI.
  return (
    <li>
      {ready ? (
        <a class="card" href={`${BASE}${game.id}/`} aria-label={`Play ${game.name}`}>
          {body}
        </a>
      ) : (
        <div class="card is-soon">{body}</div>
      )}
    </li>
  );
}

function Lobby() {
  return (
    <main>
      <header>
        <h1>Pick a game</h1>
        <p>Start a room, send the link, and play together from any browser.</p>
      </header>
      <ul class="shelf">
        {games.map((g) => (
          <GameCard key={g.id} game={g} />
        ))}
      </ul>
      <Stats />
    </main>
  );
}

const root = document.getElementById("app");
if (root) render(<Lobby />, root);
