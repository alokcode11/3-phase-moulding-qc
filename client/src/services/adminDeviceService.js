import { API_BASE_URL, REQUEST_TIMEOUT } from "./api.js";

function identifier(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{24}$/i.test(value)) {
    throw new TypeError("Invalid identifier.");
  }
  return value;
}

async function request(userId, action = "") {
  const path = "/api/admin/users/" + identifier(userId) + "/devices" + action;
  const response = await fetch(API_BASE_URL + path, {
    method: action ? "POST" : "GET",
    headers: { "X-QC-Request": "1" },
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT),
  });

  if (response.status !== (action ? 204 : 200)) {
    const error = new Error("Unable to process device request.");
    error.status = response.status;
    throw error;
  }
  if (action) return;

  const data = await response.json();
  if (!data.success || !Array.isArray(data.devices)) {
    throw new Error("Invalid device list.");
  }
  return data.devices;
}

export function listTrustedDevices(userId) {
  return request(userId);
}

export async function revokeTrustedDevice(userId, deviceId) {
  return request(userId, "/" + identifier(deviceId) + "/revoke");
}

export function revokeAllTrustedDevices(userId) {
  return request(userId, "/revoke-all");
}
