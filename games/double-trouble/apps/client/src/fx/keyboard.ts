/** Desktop shortcuts. Ignored while a text field has focus or a modifier is held. */
import { useEffect, useRef } from "preact/hooks";
import { modalOpen } from "./modal";

export interface KeyActions {
  /** Space or D; undefined when it is not possible now. */
  draw?: () => void;
  /** Space or Enter: the button that completes a choice (Swap). */
  confirm?: () => void;
  /** S */
  stay?: () => void;
  /** 1–9, then letters: the choices on screen, in order. Returns false when there is no such choice. */
  choose?: (index: number) => boolean;
  mute: () => void;
  help: () => void;
  chat: () => void;
  emoji: () => void;
  settings: () => void;
}

/** The same order as `@counter-style choice` in game.css, which prints them on the options. */
export const CHOICE_KEYS = "123456789qwrtyuiopafghjklzxvbn";

export function isTyping(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || typeof el.tagName !== "string") return false;
  return (
    el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    el.isContentEditable === true
  );
}

/** Whether the focus was moved with Tab: a focus that a closed panel gave back does not count. */
let tabbed = false;

function keyboardFocused(target: EventTarget | null): boolean {
  if (!tabbed) return false;
  const button = (target as HTMLElement | null)?.closest?.("button, a");
  return button?.matches(":focus-visible") ?? false;
}

/** Returns true when the key was handled (and its default prevented). */
export function handleKey(e: KeyboardEvent, a: KeyActions): boolean {
  // While a dialog (results, settings, chat) is open, the table's shortcuts stand down.
  if (modalOpen()) return false;
  if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return false;
  const done = (fn?: () => void) => {
    e.preventDefault();
    // A held key must never draw a second card.
    if (!e.repeat) fn?.();
    return true;
  };
  const k = e.key.toLowerCase();
  if (a.confirm && (k === " " || k === "enter") && !keyboardFocused(e.target))
    return done(a.confirm);
  const nth = CHOICE_KEYS.indexOf(k);
  if (k.length === 1 && nth >= 0 && !e.repeat && a.choose?.(nth)) {
    e.preventDefault();
    return true;
  }
  switch (k) {
    case " ":
    case "spacebar":
      // Somebody who moved to a button with Tab wants that button; a leftover focus from a click
      // (the settings gear, say) must not win from the card on the table.
      return keyboardFocused(e.target) ? false : done(a.draw);
    case "d":
      return a.draw ? done(a.draw) : false;
    case "s":
      return a.stay ? done(a.stay) : false;
    case "m":
      return done(a.mute);
    case "c":
    case "/":
      return done(a.chat);
    case "e":
      return done(a.emoji);
    case ",":
      return done(a.settings);
    case "?":
      return done(a.help);
  }
  return false;
}

export function useGameKeys(actions: KeyActions): void {
  const ref = useRef(actions);
  ref.current = actions;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      // i18n-ok: key names.
      if (/^(Tab|Escape)$/.test(e.key)) tabbed = e.key === "Tab";
      handleKey(e, ref.current);
    };
    const pointer = () => {
      tabbed = false;
    };
    document.addEventListener("keydown", on);
    document.addEventListener("pointerdown", pointer, true);
    return () => {
      document.removeEventListener("keydown", on);
      document.removeEventListener("pointerdown", pointer, true);
    };
  }, []);
}
