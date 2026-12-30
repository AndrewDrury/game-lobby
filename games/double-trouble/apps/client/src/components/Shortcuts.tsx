/** The `?` overlay: desktop keyboard shortcuts (H11). */
import { type MessageKey, t, useT } from "../i18n";
import { BottomSheet } from "./BottomSheet";

/** Key caps (some are named keys, so they come from the catalog too) and what each does. */
export const SHORTCUTS: readonly (readonly [MessageKey, MessageKey])[] = [
  ["keys.cap.draw2", "keys.draw"],
  ["keys.cap.stay", "keys.stay"],
  ["keys.cap.choose", "keys.choose"],
  ["keys.cap.chat", "keys.chat"],
  ["keys.cap.emoji", "keys.emoji"],
  ["keys.cap.settings", "keys.settings"],
  ["keys.cap.mute", "keys.mute"],
  ["keys.cap.help", "keys.help"],
];

export function Shortcuts({ onClose }: { onClose: () => void }) {
  useT();
  return (
    <BottomSheet title={t("keys.title")} onClose={onClose}>
      <dl class="kb-list">
        {SHORTCUTS.map(([keys, what]) => (
          <div key={keys} class="kb-item">
            <dt>
              <kbd>{t(keys)}</kbd>
            </dt>
            <dd>{t(what)}</dd>
          </div>
        ))}
      </dl>
    </BottomSheet>
  );
}
