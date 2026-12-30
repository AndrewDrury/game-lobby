/** Everybody else at the table: score, state and cards of each opponent, always all visible. */
import { TARGET_SCORE } from "@dt/engine";
import type { ViewMessage } from "@dt/protocol";
import { useEffect, useRef } from "preact/hooks";
import {
  actingSeat,
  opponents,
  pendingSeat,
  seatInfo,
  seatName,
  signed,
  type TablePlayer,
  totalBefore,
} from "../game/model";
import { t, useT } from "../i18n";
import { AvatarHover } from "./AvatarHover";
import { Line } from "./Card";
import { SeatOption, useOptions } from "./choice";
import { CheckIcon, CloseIcon, DotsIcon, WarningIcon } from "./icons";
import "../styles/opponents.css";

/** "BUST", "Staying", "Left": the word next to a name; null for a player still drawing. */
export function StateTag({ view, player }: { view: ViewMessage; player: TablePlayer }) {
  const seat = seatInfo(view, player.seat);
  const human = seat?.kind === "human";
  if (player.left) {
    return (
      <span class="g-tag is-left">
        <CloseIcon size={12} /> {t("state.left")}
      </span>
    );
  }
  // Who is out or done has nothing left to do this round, so being away does not matter.
  if (player.status === "active" && human && (seat.away || !seat.online)) {
    return (
      <span class="g-tag is-away">
        <WarningIcon size={12} /> {t("state.away")}
      </span>
    );
  }
  if (player.status === "busted") return <span class="g-tag is-bust">{t("state.busted")}</span>;
  if (player.status === "stayed") {
    return (
      <span class="g-tag is-stayed" title={t("state.stayed")}>
        <CheckIcon size={12} /> <span class="g-tag-word">{t("state.stayed")}</span>
      </span>
    );
  }
  if (
    view.game?.phase === "PLAYING" &&
    pendingSeat(view) === player.seat &&
    player.seat !== view.you.seat
  ) {
    return (
      <span class="g-tag is-thinking" role="img" aria-label={t("state.choosing")}>
        <DotsIcon size={14} />
      </span>
    );
  }
  return null;
}

/** The total, and what this round adds to it: "142 +23". Yours also names the goal: "142/200". */
export function Points({
  view,
  player,
  goal = false,
}: {
  view: ViewMessage;
  player: TablePlayer;
  goal?: boolean;
}) {
  return (
    <span class="g-points num">
      <b title={t("table.total")}>
        <span class="sr-only">{t("table.total")} </span>
        {signed(totalBefore(view, player))}
        {goal ? <small>/{TARGET_SCORE}</small> : null}
      </b>
      <span
        class={`g-points-round${player.status === "busted" ? " is-bust" : ""}`}
        key={player.points}
        title={t("table.round")}
      >
        <span class="sr-only">{t("table.round")} </span>
        {player.points < 0 ? signed(player.points) : `+${player.points}`}
      </span>
    </span>
  );
}

function Opponent({ view, player }: { view: ViewMessage; player: TablePlayer }) {
  const choice = useOptions();
  const option = choice?.seat(player.seat);
  const name = seatName(view, player.seat);
  const active = actingSeat(view) === player.seat;
  return (
    <li
      class={`op${active ? " is-active" : ""}${player.status === "busted" ? " is-out" : ""}${option ? " is-option" : ""}`}
      data-line={player.seat}
      data-status={player.status}
    >
      {option && choice ? <SeatOption option={option} busy={choice.busy} /> : null}
      <AvatarHover profile={seatInfo(view, player.seat)?.profile} size={28} name={name} />
      <span class="op-name g-name" title={name}>
        {name}
      </span>
      <StateTag view={view} player={player} />
      <Points view={view} player={player} />
      <Line player={player} size="mini" class="op-line" />
    </li>
  );
}

export function Players({ view }: { view: ViewMessage }) {
  useT();
  const list = opponents(view);
  const box = useRef<HTMLUListElement>(null);
  const active = actingSeat(view);
  // On a small screen with many players the list scrolls: keep whoever acts in view.
  useEffect(() => {
    box.current
      ?.querySelector<HTMLElement>(`[data-line="${active}"]`)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [active]);
  return (
    <ul ref={box} class={`ops n-${list.length}`} aria-label={t("opp.aria")}>
      {list.map((p) => (
        <Opponent key={p.seat} view={view} player={p} />
      ))}
    </ul>
  );
}
