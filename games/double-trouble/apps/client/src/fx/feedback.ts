/** One call per moment of the game: the matching sound and haptic. */
import { type HapticName, haptic } from "./haptics";
import { play, type SoundName } from "./sound";

export type Moment =
  | "yourTurn"
  | "press"
  | "draw"
  | "myDraw"
  | "stay"
  | "bust"
  | "myBust"
  | "action"
  | "bonus"
  | "error"
  | "win"
  | "gameEnd"
  | "join";

export const MOMENTS: Readonly<Record<Moment, { sound?: SoundName; haptic?: HapticName }>> = {
  yourTurn: { sound: "yourTurn", haptic: "notify" },
  press: { haptic: "tick" },
  draw: { sound: "pick" },
  myDraw: { sound: "land", haptic: "land" },
  stay: { sound: "mark" },
  bust: { sound: "penalty" },
  myBust: { sound: "penalty", haptic: "error" },
  action: { sound: "reveal", haptic: "medium" },
  bonus: { sound: "lock", haptic: "heavy" },
  error: { sound: "error", haptic: "error" },
  win: { sound: "fanfare", haptic: "success" },
  gameEnd: { sound: "gameEnd", haptic: "success" },
  join: { sound: "join" },
};

export function feedback(moment: Moment, opts: { semitones?: number } = {}): void {
  const m = MOMENTS[moment];
  if (m.sound) play(m.sound, opts);
  if (m.haptic) haptic(m.haptic);
}
