/** How to play, in our own words: the idea, the special cards, scoring. */
import { CARD_KEYS, type CardKey, cardDef } from "@dt/engine";
import { cardName } from "../game/model";
import { type MessageKey, t, useT } from "../i18n";
import { BottomSheet } from "./BottomSheet";
import { Card } from "./Card";

const BASICS: readonly MessageKey[] = ["help.b1", "help.b2", "help.b3", "help.b4", "help.b5"];
const SCORING: readonly MessageKey[] = ["help.s1", "help.s2", "help.s3", "help.s4"];
const NUMBERS: readonly CardKey[] = ["zero", "unlucky7", "lucky13"];
const ACTIONS = CARD_KEYS.filter((c) => cardDef(c).kind === "action");

function CardList({ cards }: { cards: readonly CardKey[] }) {
  return (
    <ul class="htp-cards">
      {cards.map((c) => (
        <li key={c}>
          <Card card={c} size="mid" silent />
          <span>
            <strong>{cardName(c)}</strong> {t(`help.${c}` as MessageKey)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function HowToPlay({ onClose }: { onClose: () => void }) {
  useT();
  return (
    <BottomSheet title={t("help.title")} onClose={onClose}>
      <ol class="htp-list">
        {BASICS.map((b) => (
          <li key={b}>{t(b)}</li>
        ))}
      </ol>
      <h3>{t("help.numbers")}</h3>
      <CardList cards={NUMBERS} />
      <h3>{t("help.actions")}</h3>
      <CardList cards={ACTIONS} />
      <h3>{t("help.minus")}</h3>
      <CardList cards={["minus4", "half"]} />
      <h3>{t("help.scoring")}</h3>
      <ul class="htp-list">
        {SCORING.map((b) => (
          <li key={b}>{t(b)}</li>
        ))}
      </ul>
      <h3>{t("mode.brutal")}</h3>
      <p>{t("help.brutal")}</p>
    </BottomSheet>
  );
}
