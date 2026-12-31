import { describe, expect, it } from "vitest";
import { installPlatform } from "./install";

const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const ipad = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const android = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const windows = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

describe("installPlatform", () => {
  it("knows iPhones, iPads and Android phones", () => {
    expect(installPlatform(iphone, 5)).toBe("ios");
    expect(installPlatform(ipad, 5)).toBe("ios");
    expect(installPlatform(android, 5)).toBe("android");
  });

  it("leaves computers alone", () => {
    expect(installPlatform(windows, 0)).toBeNull();
    expect(installPlatform(ipad, 0)).toBeNull();
  });

  it("spots browsers inside other apps", () => {
    expect(installPlatform(`${iphone} [FBAN/FBIOS;FBAV/480.0]`, 5)).toBe("in-app");
    expect(installPlatform(android.replace("K)", "K; wv)"), 5)).toBe("in-app");
  });
});
