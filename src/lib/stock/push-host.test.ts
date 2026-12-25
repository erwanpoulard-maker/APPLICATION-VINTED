import { describe, expect, it } from "vitest";
import { isPushEndpoint } from "./push-host";

describe("isPushEndpoint", () => {
  it("accepte les services des navigateurs", () => {
    for (const u of ["https://web.push.apple.com/abc", "https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-par02p.notify.windows.com/w/?token=x"])
      expect(isPushEndpoint(u)).toBe(true);
  });
  it("refuse toute autre adresse", () => {
    for (const u of ["https://169.254.169.254/latest", "https://push.apple.com.exemple.fr/x", "https://fcm.googleapis.com:8443/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com@exemple.fr/x", "", "abc"])
      expect(isPushEndpoint(u)).toBe(false);
  });
});
