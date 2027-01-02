import assert from "node:assert/strict";
import test from "node:test";
import { readLocationOnce } from "../../src/staff/location";

type Get = Geolocation["getCurrentPosition"];
const geo = (getCurrentPosition: Get) => ({ getCurrentPosition });
const position = (latitude: number, longitude: number, accuracy: number) =>
  ({ coords: { latitude, longitude, accuracy } }) as GeolocationPosition;

test("reads a fresh position exactly once", async () => {
  let calls = 0;
  const reading = await readLocationOnce(
    geo((ok, _error, options) => {
      calls += 1;
      assert.equal(options?.maximumAge, 0);
      ok(position(-33.42, -70.61, 12));
    })
  );
  assert.equal(calls, 1);
  assert.deepEqual(reading, {
    location_status: "captured",
    location: { latitude: -33.42, longitude: -70.61, accuracy_m: 12 }
  });
});

test("denial, failure, bad data and missing support still resolve", async () => {
  const failing = (code: number) => geo((_ok, error) => error?.({ code } as GeolocationPositionError));
  assert.deepEqual(await readLocationOnce(failing(1)), { location_status: "denied" });
  assert.deepEqual(await readLocationOnce(failing(2)), { location_status: "unavailable" });
  assert.deepEqual(await readLocationOnce(failing(3)), { location_status: "unavailable" });
  assert.deepEqual(await readLocationOnce(geo((ok) => ok(position(Number.NaN, 0, 1)))), { location_status: "unavailable" });
  assert.deepEqual(await readLocationOnce(geo(() => { throw new Error("blocked"); })), { location_status: "unavailable" });
  assert.deepEqual(await readLocationOnce(undefined), { location_status: "unavailable" });
});

test("an unanswered permission prompt cannot block the punch", async () => {
  assert.deepEqual(await readLocationOnce(geo(() => {}), 5), { location_status: "unavailable" });
});
