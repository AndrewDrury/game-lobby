/** Score tables: one round (with how each score came about), the final ranking, and every round. */
import { type ScoreParts, TARGET_SCORE } from "@dt/engine";
import type { ViewMessage } from "@dt/protocol";
import {
  recordLabel,
  recordText,
  seatInfo,
  seatName,
  signed,
  type TablePlayer,
  tablePlayers,
  tieInfo,
} from "../game/model";
import { t, useT } from "../i18n";
import { AvatarHover } from "./AvatarHover";
import { Line } from "./Card";
import { CrownIcon, TieIcon } from "./icons";

export function rankPlayers(view: ViewMessage): TablePlayer[] {
  return tablePlayers(view).sort((a, b) => b.total - a.total || a.seat - b.seat);
}

/** Competition ranking by total (1, 1, 3): equal totals share a rank. Parallel to `rankPlayers`. */
export function rankNumbers(ranked: readonly TablePlayer[]): number[] {
  return ranked.map((p) => ranked.findIndex((q) => q.total === p.total) + 1);
}

/** Round score of a seat in the last finished round. */
export const lastRound = (view: ViewMessage, seat: number): number =>
  view.game?.history[view.game.history.length - 1]?.[seat] ?? 0;

/** How a round score came about: "43 ÷2 −6 +15". Empty when the number speaks for itself. */
export function sumText(p: ScoreParts): string {
  const steps = [
    p.half ? "÷2" : "",
    p.minus > 0 ? `−${p.minus}` : "",
    p.zero ? "×0" : "",
    p.bonus > 0 ? `+${p.bonus}` : "",
    p.attack !== 0 ? `−${Math.abs(p.attack)}` : "",
  ].filter(Boolean);
  return steps.length > 0 ? [p.numbers, ...steps].join(" ") : "";
}

function PlayerName({ view, seat }: { view: ViewMessage; seat: number }) {
  const name = seatName(view, seat);
  return (
    <>
      <AvatarHover profile={seatInfo(view, seat)?.profile} size={22} name={name} />{" "}
      <span class="g-name" title={name}>
        {name}
      </span>
    </>
  );
}

export function RoundTable({ view }: { view: ViewMessage }) {
  useT();
  const parts = view.game?.result?.parts ?? [];
  return (
    <table class="g-results g-round" data-testid="round-table">
      <thead>
        <tr>
          <th scope="col">{t("table.player")}</th>
          <th scope="col">{t("table.round")}</th>
          <th scope="col">{t("table.total")}</th>
        </tr>
      </thead>
      <tbody>
        {rankPlayers(view).map((p) => {
          const sum = parts[p.seat];
          const score = lastRound(view, p.seat);
          return (
            <tr key={p.seat} data-seat={p.seat} class={p.seat === view.you.seat ? "is-you" : ""}>
              <th scope="row">
                <PlayerName view={view} seat={p.seat} />
                <Line player={p} size="mini" />
                <i
                  class="g-progress"
                  style={{
                    "--from": Math.max(0, Math.min(1, (p.total - score) / TARGET_SCORE)),
                    "--to": Math.max(0, Math.min(1, p.total / TARGET_SCORE)),
                  }}
                />
              </th>
              <td class="num">
                <b>{score < 0 ? signed(score) : `+${score}`}</b>
                {p.left ? (
                  <small class="g-sum">{t("state.left")}</small>
                ) : p.status === "busted" ? (
                  <small class="g-sum is-bust">{t("state.busted")}</small>
                ) : sum && sumText(sum) ? (
                  <small class="g-sum">{sumText(sum)}</small>
                ) : null}
              </td>
              <td class="num g-total">{signed(p.total)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function ScoreTable({ view }: { view: ViewMessage }) {
  useT();
  const { winnerSeats, tie } = tieInfo(view);
  const ranked = rankPlayers(view);
  const ranks = rankNumbers(ranked);
  return (
    <table class="g-results">
      <thead>
        <tr>
          <th scope="col">{t("table.player")}</th>
          <th scope="col">{t("table.total")}</th>
          <th scope="col">{t("table.record")}</th>
        </tr>
      </thead>
      <tbody>
        {ranked.map((p, i) => {
          const win = winnerSeats.includes(p.seat);
          const seat = seatInfo(view, p.seat);
          const rec = seat?.kind === "human" ? seat.record : undefined;
          return (
            <tr
              key={p.seat}
              class={`${win ? "is-winner" : ""}${p.seat === view.you.seat ? " is-you" : ""}`}
              data-winner={win ? "true" : undefined}
            >
              <th scope="row">
                <span class="num g-rank">{ranks[i]}.</span>{" "}
                {win && tie ? (
                  <span class="g-tie-badge">
                    <TieIcon size={14} /> {t("table.tie")}
                  </span>
                ) : win ? (
                  <CrownIcon size={16} title={t("table.winner")} />
                ) : null}{" "}
                <PlayerName view={view} seat={p.seat} />
              </th>
              <td class="num g-total">{signed(p.total)}</td>
              <td class="num" data-record>
                {rec ? (
                  <span role="img" aria-label={recordLabel(rec)}>
                    {recordText(rec)}
                  </span>
                ) : (
                  "–"
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Every round of the game: one column per player. */
export function RoundsTable({ view }: { view: ViewMessage }) {
  useT();
  const g = view.game;
  if (!g) return null;
  // A very long game only sends its last rounds.
  const mark = (seat: number) =>
    [seat === view.you.seat ? "is-you" : "", g.winners.includes(seat) ? "is-winner" : ""].join(" ");
  const first = g.round - g.history.length + 1;
  return (
    <div class="g-rounds-scroll">
      <table class={`g-results g-rounds${g.players.length > 5 ? " is-many" : ""}`}>
        <thead>
          <tr>
            <th scope="col">{t("table.round")}</th>
            {g.players.map((p, seat) => (
              <th key={p.seatId} scope="col" class={mark(seat)}>
                <AvatarHover
                  profile={seatInfo(view, seat)?.profile}
                  size={24}
                  name={seatName(view, seat)}
                />
                <span class="g-col-name">{seatName(view, seat)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {g.history.map((scores, i) => (
            <tr key={first + i}>
              <th scope="row" class="num">
                {first + i}
              </th>
              {scores.map((s, seat) => (
                <td key={seat} class={`num ${mark(seat)}`}>
                  {signed(s)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{t("table.total")}</th>
            {g.players.map((p, seat) => (
              <td key={p.seatId} class={`num ${mark(seat)}`}>
                <b>{signed(p.total)}</b>
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
