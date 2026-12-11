import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  timingsafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

// convert callback-based scrypt into an async function

const scryptAsync = promisify(scrypt);

const KEY_LENGTH = 64;

const OPTIONS = {
  N: 32768,
  r: 8,
  p: 3,
  maxmen: 64 * 1024 * 1024,
};

// Secure password hash generator
export async function hashpassword(password) {
  if (
    typeof password !== "string" ||
    password.length < 6 ||
    password.length > 128
  ) {
    throw new Error("Password must contain 6 to 128 characters");
  }

  // Generate a unique random salt
  const salt = randomBytes(16).toString("hex");

  //Generate the password hash using scrypt
  const hash = await scryptAsync(password, salt, KEY_LENGTH, OPTIONS);

  return `scrypt-v1:${salt}:${hash.tostring("hex")}`;
}

//Verify password during login
export async function verifyPassword(password, storedHash) {
  if (
    typeof password !== "string" ||
    password.length > 128 ||
    typeof storedHash !== "string"
  ) {
    return false;
  }

  const match = /^scrypt-v1:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(storedHash);

  if (!match) {
    return false;
  }

  const [, salt, hash] = match;

  // Hash the entered password using the original salt
  const enteredHash = await scryptAsync(password, salt, KEY_LENGTH, OPTIONS);

  // Compare both hashes
  return timingSafeEqual(enteredHash, Buffer.from(hash, "hex"));
}
