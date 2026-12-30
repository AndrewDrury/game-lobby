import { useEffect, useState } from "preact/hooks";
import games from "../../../games.json";
import { type PlayedGame, type Result, readAll, totals } from "./stats";

const PAGE = 10;
const RESULT: Record<Result, string> = { W: "Won", T: "Tied", L: "Lost" };
const nameOf = (id: string) => games.find((g) => g.id === id)?.name ?? id;
const load = () => readAll(games, (key) => localStorage.getItem(key));
const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function useAllGames(): PlayedGame[] {
  const [played, setPlayed] = useState(load);
  useEffect(() => {
    const refresh = () => setPlayed(load());
    // "storage": a game finished in another tab. "pageshow": Back from a game may reuse this page.
    addEventListener("storage", refresh);
    addEventListener("pageshow", refresh);
    return () => {
      removeEventListener("storage", refresh);
      removeEventListener("pageshow", refresh);
    };
  }, []);
  return played;
}

function Recent({ played }: { played: PlayedGame[] }) {
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const shown = filter ? played.filter((g) => g.gameId === filter) : played;
  const ids = [...new Set(played.map((g) => g.gameId))];
  return (
    <>
      <div class="recent-head">
        <h3>Recent games</h3>
        {ids.length > 1 ? (
          <select
            aria-label="Show games of"
            value={filter}
            onChange={(e) => {
              setFilter(e.currentTarget.value);
              setLimit(PAGE);
            }}
          >
            <option value="">All games</option>
            {ids.map((id) => (
              <option key={id} value={id}>
                {nameOf(id)}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      <ol class="recent">
        {shown.slice(0, limit).map((g) => (
          <li key={`${g.gameId}:${g.code}:${g.game}`}>
            <span class={`result is-${g.result}`}>{RESULT[g.result]}</span>
            <span class="what">
              <strong>{nameOf(g.gameId)}</strong>
              {g.opponents.length > 0 ? (
                <span>
                  {g.myScore === undefined ? "" : `You ${g.myScore}, `}
                  {g.opponents.map((o) => `${o.name} ${o.score}`).join(", ")}
                </span>
              ) : null}
            </span>
            <time dateTime={new Date(g.at).toISOString()}>{formatDate.format(g.at)}</time>
          </li>
        ))}
      </ol>
      {shown.length > limit ? (
        <button type="button" class="more" onClick={() => setLimit(limit + PAGE)}>
          Show more
        </button>
      ) : null}
    </>
  );
}

export function Stats() {
  const played = useAllGames();
  const all = totals(played);
  const rows = games
    .map((g) => ({ ...g, ...totals(played.filter((p) => p.gameId === g.id)) }))
    .filter((g) => g.played > 0);
  return (
    <section class="stats" aria-labelledby="stats-title">
      <h2 id="stats-title">Your stats</h2>
      {all.played === 0 ? (
        <p class="note">Finish a game and your results show up here.</p>
      ) : (
        <>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Game</th>
                  <th scope="col">Played</th>
                  <th scope="col">Won</th>
                  <th scope="col">Tied</th>
                  <th scope="col">Lost</th>
                  <th scope="col">Win rate</th>
                  <th scope="col">Best score</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((g) => (
                  <tr key={g.id}>
                    <th scope="row">{g.name}</th>
                    <td>{g.played}</td>
                    <td>{g.wins}</td>
                    <td>{g.ties}</td>
                    <td>{g.losses}</td>
                    <td>{g.winPercent}%</td>
                    <td>{g.bestScore ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
              {rows.length > 1 ? (
                <tfoot>
                  <tr>
                    <th scope="row">All games</th>
                    <td>{all.played}</td>
                    <td>{all.wins}</td>
                    <td>{all.ties}</td>
                    <td>{all.losses}</td>
                    <td>{all.winPercent}%</td>
                    <td />
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
          <Recent played={played} />
          <p class="note">Stats are saved in this browser only.</p>
        </>
      )}
    </section>
  );
}
