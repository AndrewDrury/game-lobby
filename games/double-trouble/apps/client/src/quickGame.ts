/** Creates a private room with computer players and starts it. */
import { DEFAULT_PLAYERS, PLAYER_NAME_MAX, ROOM_NAME_MAX } from "@dt/protocol";
import { createGame, startGame } from "./api";
import { t } from "./i18n";
import { rememberedName, rememberedProfile } from "./remembered";
import { navigate } from "./router";
import { saveSession } from "./session";

/** Nobody has to type it: the room is not listed and needs no other people. */
function randomPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function quickGame(): Promise<void> {
  const name = (rememberedName() || t("home.guest")).slice(0, PLAYER_NAME_MAX);
  const roomName = t("home.cpuRoom").slice(0, ROOM_NAME_MAX);
  const res = await createGame({
    roomName,
    name,
    password: randomPassword(),
    maxPlayers: DEFAULT_PLAYERS,
    listed: false,
    profile: rememberedProfile(),
    cpuCount: DEFAULT_PLAYERS - 1,
    brutal: false,
  });
  saveSession(res.code, { token: res.token, seatId: res.seatId, name, roomName });
  await startGame(res.code, res.token);
  navigate("game", res.code);
}
