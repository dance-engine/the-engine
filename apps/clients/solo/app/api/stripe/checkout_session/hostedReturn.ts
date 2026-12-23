import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

// Split the return state between this tab and a short-lived HttpOnly cookie.
// Neither the URL nor browser storage contains readable attendee details.
type HostedReturn = {
  sessionId: string;
  clientSecret: string;
  cart: unknown;
  eventId: string;
  organisation: string;
  expiresAt: number;
};

const cookieName = (id: string) => `hosted-${id}`;
const path = "/api/stripe/checkout_session/expire";

export function hostedRedirect(url: string, state: HostedReturn) {
  const id = randomBytes(16).toString("hex");
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([iv, cipher.update(JSON.stringify(state)), cipher.final(), cipher.getAuthTag()]);
  const response = NextResponse.json({ url, hosted: { id, payload: encrypted.toString("base64url") } });
  response.cookies.set(cookieName(id), key.toString("base64url"), {
    httpOnly: true, sameSite: "lax", secure: url.startsWith("https:") && process.env.NODE_ENV === "production",
    path, expires: new Date(state.expiresAt),
  });
  return response;
}

export function readReturn(request: NextRequest, hosted: { id: string; payload: string }, organisation: string, eventId: string) {
  try {
    const key = request.cookies.get(cookieName(hosted.id))?.value;
    if (!key) return null;
    const data = Buffer.from(hosted.payload, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", Buffer.from(key, "base64url"), data.subarray(0, 12));
    decipher.setAuthTag(data.subarray(-16));
    const state: HostedReturn = JSON.parse(Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]).toString());
    return state.organisation === organisation && state.eventId === eventId && state.expiresAt > Date.now() ? state : null;
  } catch {
    return null;
  }
}
