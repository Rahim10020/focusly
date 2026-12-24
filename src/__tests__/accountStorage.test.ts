import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEYS } from "@/constants";
import {
  claimAccountStorage,
  clearAccountStorage,
} from "@/lib/utils/accountStorage";

describe("account storage", () => {
  beforeEach(() => {
    localStorage.clear();
    claimAccountStorage("ada");
    localStorage.setItem(STORAGE_KEYS.TASKS, "[1]");
    localStorage.setItem(STORAGE_KEYS.SETTINGS, "{}");
  });

  it("keeps the data of the account that comes back", () => {
    claimAccountStorage("ada");

    expect(localStorage.getItem(STORAGE_KEYS.TASKS)).toBe("[1]");
  });

  it("removes the data of the previous account, not the device settings", () => {
    claimAccountStorage("grace");

    expect(localStorage.getItem(STORAGE_KEYS.TASKS)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.SETTINGS)).toBe("{}");
  });

  it("leaves nothing behind after signing out", () => {
    clearAccountStorage();

    expect(localStorage.getItem(STORAGE_KEYS.TASKS)).toBeNull();
  });
});
