import { ERROR_CODES } from "@dt/protocol";
import { describe, expect, it } from "vitest";
import { errorText, t } from "../src/i18n";

const GENERIC_ERROR = t("err.generic");

describe("errorText", () => {
  it.each(ERROR_CODES)("has friendly text for %s", (code) => {
    const text = errorText(code);
    expect(text).not.toBe(GENERIC_ERROR);
    expect(text).not.toMatch(/E_/);
  });

  it("falls back for unknown codes", () => {
    expect(errorText("E_WHATEVER")).toBe(GENERIC_ERROR);
    expect(errorText("__proto__")).toBe(GENERIC_ERROR);
  });
});
