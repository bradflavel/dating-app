// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isPushEndpoint } from "./endpoints";

describe("isPushEndpoint", () => {
  it("accepts the browsers' push services", () => {
    for (const url of [
      "https://fcm.googleapis.com/fcm/send/abc:def",
      "https://updates.push.services.mozilla.com/wpush/v2/gAAAA",
      "https://web.push.apple.com/QGuQyavXut",
      "https://wns2-par02p.notify.windows.com/w/?token=abc",
    ]) {
      expect(isPushEndpoint(url)).toBe(true);
    }
  });

  it("refuses anything that could point the server somewhere else", () => {
    for (const url of [
      "http://fcm.googleapis.com/fcm/send/abc", // not https
      "https://fcm.googleapis.com:8443/fcm/send/abc", // other port
      "https://user:pass@fcm.googleapis.com/fcm/send/abc",
      "https://fcm.googleapis.com.evil.example/x",
      "https://evil.example/fcm.googleapis.com",
      "https://169.254.169.254/latest/meta-data",
      "https://localhost/push",
      "https://web.push.apple.com.attacker.dev/x",
      "not a url",
      "",
    ]) {
      expect(isPushEndpoint(url)).toBe(false);
    }
  });
});
