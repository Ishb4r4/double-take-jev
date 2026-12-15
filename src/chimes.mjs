// The shuffle is public but random. So that the receiver doesn't even need
// request.json, we play that seed on a second instrument. 6^16 > 2^40.
// A 32-bit seed, plus CRC-8/ATM to reject most bad readings. No ID or x/y.
export const bells = [587.33, 659.26, 783.99, 1174.66, 1318.51, 1567.98];
function crc(seed) {
  let x = 0;
  for (let i = 31; i >= 0; i--) {
    const bit = ((x >>> 7) ^ (seed >>> i)) & 1;
    x = ((x << 1) & 255) ^ (bit ? 7 : 0);
  }
  return x;
}
export function toChimes(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32) throw Error("Invalid shuffle");
  return Array.from((seed * 256 + crc(seed)).toString(6).padStart(16, "0"), Number);
}
export function fromChimes(pitches) {
  if (pitches.length !== 16 || !Array.from(pitches).every((i) => Number.isInteger(i) && i >= 0 && i < 6))
    throw Error("Invalid chimes");
  const n = parseInt(pitches.join(""), 6),
    seed = Math.floor(n / 256);
  if (seed >= 2 ** 32 || n % 256 !== crc(seed)) throw Error("Shuffle check failed");
  return seed;
}
