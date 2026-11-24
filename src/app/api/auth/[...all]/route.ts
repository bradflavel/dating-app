import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/auth/server";

// All Better Auth endpoints: /api/auth/sign-in/social, /api/auth/callback/google, ...
export async function GET(request: Request) {
  return toNextJsHandler(getAuth()).GET(request);
}

export async function POST(request: Request) {
  return toNextJsHandler(getAuth()).POST(request);
}
