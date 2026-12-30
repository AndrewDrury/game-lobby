import {
  CreateGameReqSchema,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_NAME_MAX,
  ROOM_NAME_MAX,
  ROOM_NAME_MIN,
} from "@dt/protocol";
import { useEffect, useRef, useState } from "preact/hooks";
import { createGame } from "../api";
import { Button } from "../components/Button";
import {
  Field,
  FieldError,
  issuesByField,
  requestErrorText,
  useErrorFocus,
} from "../components/Field";
import { PasswordField } from "../components/PasswordField";
import { ProfileField } from "../components/ProfileField";
import { t, useT } from "../i18n";
import { primeInvite } from "../invite";
import {
  getRemembered,
  rememberedName,
  rememberedProfile,
  rememberMaxPlayers,
  rememberSubmit,
} from "../remembered";
import { navigate } from "../router";
import { saveSession } from "../session";

const fieldText = (): Record<string, string> => ({
  roomName: t("field.roomName", { min: ROOM_NAME_MIN, max: ROOM_NAME_MAX }),
  name: t("field.name", { max: PLAYER_NAME_MAX }),
  password: t("field.password"),
  maxPlayers: t("field.maxPlayers"),
});

const SIZES = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i);

const segStyle = (on: boolean) => ({
  flex: "1 1 0",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: "var(--tap)",
  borderRadius: "var(--r-box)",
  fontWeight: "var(--fw-bold)",
  cursor: "pointer",
  background: on ? "var(--accent)" : "transparent",
  color: on ? "var(--on-accent)" : "var(--ink)",
});

/** One row of numbers to pick from (radio buttons underneath). */
function NumberChoice(p: {
  legend: string;
  name: string;
  options: readonly number[];
  value: number;
  onChange: (n: number) => void;
  error?: string;
}) {
  return (
    <fieldset class="stack" style={{ border: 0, padding: 0, margin: 0, gap: "var(--s1)" }}>
      <legend style={{ fontWeight: "var(--fw-bold)", padding: 0 }}>{p.legend}</legend>
      <div
        class="row"
        style={{
          gap: "2px",
          padding: "var(--s1)",
          borderRadius: "var(--r-button)",
          background: "var(--table)",
        }}
      >
        {p.options.map((n) => (
          <label key={n} class="seg-opt" style={segStyle(n === p.value)}>
            <input
              type="radio"
              name={p.name}
              class="sr-only"
              value={String(n)}
              aria-label={String(n)}
              checked={n === p.value}
              onChange={() => p.onChange(n)}
            />
            <span class="num" aria-hidden="true">
              {n}
            </span>
          </label>
        ))}
      </div>
      <FieldError text={p.error} />
    </fieldset>
  );
}

export function CreateGame() {
  useT();
  const [initial] = useState(getRemembered);
  const [roomName, setRoomName] = useState(initial.roomName);
  const [name, setName] = useState(rememberedName);
  const [password, setPassword] = useState(initial.password);
  const [maxPlayers, setMaxPlayers] = useState(initial.maxPlayers);
  const [cpuCount, setCpuCount] = useState(0);
  const [brutal, setBrutal] = useState(false);
  const [listed, setListed] = useState(true);
  const [profile, setProfile] = useState(rememberedProfile);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  const form = useErrorFocus(errors);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const submit = async (e: Event) => {
    e.preventDefault();
    if (busy) return;
    setFormError(null);
    const parsed = CreateGameReqSchema.safeParse({
      roomName,
      name,
      password,
      maxPlayers,
      listed,
      profile,
      cpuCount: Math.min(cpuCount, maxPlayers - 1),
      brutal,
    });
    if (!parsed.success) {
      setErrors(issuesByField(parsed.error.issues, fieldText()));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const res = await createGame(parsed.data);
      saveSession(res.code, {
        token: res.token,
        seatId: res.seatId,
        name: parsed.data.name,
        roomName: parsed.data.roomName,
      });
      rememberSubmit({
        code: res.code,
        name: parsed.data.name,
        roomName: parsed.data.roomName,
        password: parsed.data.password,
        maxPlayers: parsed.data.maxPlayers,
        profile,
      });
      primeInvite(res.code, res.inviteKey);
      // navigate() writes ?game=CODE with history.replaceState.
      navigate("waiting", res.code);
    } catch (err) {
      if (alive.current) setFormError(requestErrorText(err));
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  return (
    <main class="stack" style={{ paddingBlock: "var(--s6)" }}>
      <div class="row" style={{ justifyContent: "space-between" }}>
        <h1 style={{ fontSize: "var(--fs-title)" }}>{t("create.title")}</h1>
        <Button onClick={() => navigate("home")}>{t("common.back")}</Button>
      </div>
      <form
        ref={form}
        class="card stack"
        onSubmit={submit}
        noValidate
        style={{ maxWidth: "560px" }}
      >
        <Field
          label={t("field.roomName.label")}
          name="roomName"
          value={roomName}
          onValue={setRoomName}
          error={errors.roomName}
          maxLength={ROOM_NAME_MAX}
          autocomplete="off"
          enterkeyhint="next"
          autofocus
        />
        <ProfileField
          value={profile}
          onChange={setProfile}
          form={
            <>
              {" "}
              <PasswordField
                value={password}
                onValue={setPassword}
                error={errors.password}
                hint={t("create.passwordHint")}
                enterkeyhint="next"
              />
              <NumberChoice
                legend={t("create.maxPlayers")}
                name="maxPlayers"
                options={SIZES}
                value={maxPlayers}
                onChange={(n) => {
                  setMaxPlayers(n);
                  rememberMaxPlayers(n);
                }}
                error={errors.maxPlayers}
              />
              <NumberChoice
                legend={t("create.cpuOpponents")}
                name="cpuCount"
                options={Array.from({ length: maxPlayers }, (_, i) => i)}
                value={Math.min(cpuCount, maxPlayers - 1)}
                onChange={setCpuCount}
              />
              <label class="row" style={{ minHeight: "var(--tap)", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  name="brutal"
                  checked={brutal}
                  onChange={(e) => setBrutal(e.currentTarget.checked)}
                  style={{ width: "22px", height: "22px", flex: "none" }}
                />
                <span>
                  <strong>{t("mode.brutal")}</strong>{" "}
                  <span class="muted">{t("mode.brutalHint")}</span>
                </span>
              </label>
              <label class="row" style={{ minHeight: "var(--tap)", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  name="listed"
                  checked={listed}
                  onChange={(e) => setListed(e.currentTarget.checked)}
                  style={{ width: "22px", height: "22px" }}
                />
                <span>{t("create.listed")}</span>
              </label>
              <FieldError text={formError} />
              <Button type="submit" variant="primary" block busy={busy}>
                {t("create.title")}
              </Button>
            </>
          }
        >
          <Field
            label={t("field.yourName")}
            name="name"
            value={name}
            onValue={setName}
            error={errors.name}
            maxLength={PLAYER_NAME_MAX}
            autocomplete="nickname"
            enterkeyhint="next"
          />
        </ProfileField>
      </form>
    </main>
  );
}
