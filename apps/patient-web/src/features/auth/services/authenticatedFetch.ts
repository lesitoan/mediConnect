import { getSessionActivity } from "../sessionActivity";
import { clearStoredSession } from "../sessionStore";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:4000/api/v1";

let inflightRefresh: Promise<boolean> | null = null;

async function refreshSession() {
  if (!inflightRefresh) {
    inflightRefresh = fetch(`${API_URL}/authentication/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    })
      .then((response) => response.ok)
      .finally(() => {
        inflightRefresh = null;
      });
  }
  return inflightRefresh;
}

export async function authenticatedFetch(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const request = () =>
    fetch(`${API_URL}${path}`, {
      ...init,
      credentials: "include",
      headers: new Headers({ ...Object.fromEntries(new Headers(init?.headers)), "X-Session-Activity": getSessionActivity() }),
    });

  let response = await request();
  const isPublicAuthPath =
    path.startsWith("/authentication/") &&
    path !== "/authentication/change_password" &&
    path !== "/authentication/logout";
  if (response.status !== 401 || isPublicAuthPath) {
    return response;
  }

  try {
    if (!(await refreshSession())) {
      clearStoredSession();
      return response;
    }
  } catch {
    clearStoredSession();
    return response;
  }

  response = await request();
  if (response.status === 401 && path !== "/authentication/change_password") {
    clearStoredSession();
  }
  return response;
}
