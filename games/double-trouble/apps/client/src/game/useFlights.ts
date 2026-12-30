/**
 * Cards travel: from the deck to the player who draws, from one player to another, or away.
 * A copy of the card flies over the page while the real one stays hidden until it lands. Only for
 * changes that happen live, and never with reduced motion.
 */
import type { GameEvent } from "@dt/engine";
import { useLayoutEffect } from "preact/hooks";
import { reducedMotion } from "../fx/motion";

const FLIGHT_MS = 420;

const lineOf = (seat: number) => document.querySelector<HTMLElement>(`[data-line="${seat}"]`);
const deck = () => document.querySelector<HTMLElement>(".deck");
const landed = (seat: number, card: string): HTMLElement | null => {
  const found = lineOf(seat)?.querySelectorAll<HTMLElement>(`.cd[data-card="${card}"]`);
  return found?.[found.length - 1] ?? null;
};

/** Flies `look` (a card element) between two places on the page. */
function fly(look: HTMLElement, from: DOMRect, to: DOMRect, hide: HTMLElement | null, delay = 0) {
  if (typeof look.animate !== "function" || to.width === 0 || from.width === 0) return;
  const copy = look.cloneNode(true) as HTMLElement;
  copy.classList.add("is-flying");
  copy.setAttribute("aria-hidden", "true");
  copy.removeAttribute("role");
  const size = look.getBoundingClientRect();
  Object.assign(copy.style, { left: `${to.left}px`, top: `${to.top}px` });
  document.body.append(copy);
  const dx = from.left + from.width / 2 - (to.left + size.width / 2);
  const dy = from.top + from.height / 2 - (to.top + size.height / 2);
  const move = copy.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(1.15)`, opacity: 0.4 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 14}px) scale(1.35)`, opacity: 1 },
      { transform: "none", opacity: 1 },
    ],
    { duration: FLIGHT_MS, delay, easing: "cubic-bezier(0.3, 0.7, 0.2, 1)", fill: "backwards" },
  );
  hide?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: FLIGHT_MS + delay });
  const done = () => copy.remove();
  move.onfinish = done;
  move.oncancel = done;
}

export function useFlights(version: number, events: readonly GameEvent[]): void {
  useLayoutEffect(() => {
    if (events.length === 0 || reducedMotion() || document.hidden) return;
    for (const e of events) {
      if (e.type === "draw") {
        const el = landed(e.seat, e.card);
        const from = deck()?.getBoundingClientRect();
        if (el && from) fly(el, from, el.getBoundingClientRect(), el);
      } else if (e.type === "play" || e.type === "steal") {
        const el = landed(e.type === "play" ? e.target : e.seat, e.card);
        const from =
          e.type === "steal" ? lineOf(e.from) : document.querySelector<HTMLElement>(".stage-card");
        if (el && from) fly(el, from.getBoundingClientRect(), el.getBoundingClientRect(), el);
      } else if (e.type === "swap") {
        const one = landed(e.b.seat, e.a.card);
        const two = landed(e.a.seat, e.b.card);
        const a = lineOf(e.a.seat)?.getBoundingClientRect();
        const b = lineOf(e.b.seat)?.getBoundingClientRect();
        if (one && a) fly(one, a, one.getBoundingClientRect(), one);
        if (two && b) fly(two, b, two.getBoundingClientRect(), two);
      } else if (e.type === "discard") {
        const look = document.querySelector<HTMLElement>(".stage-card .cd");
        const from = lineOf(e.from)?.getBoundingClientRect();
        const to = deck()?.getBoundingClientRect();
        if (look && from && to) fly(look, from, to, null);
      }
    }
  }, [version]);
}
