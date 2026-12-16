
const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";

let accessToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function isTaskConflict(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409;
}

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data?: T;
};

async function refreshAccessToken(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        accessToken = null;
        return false;
      }

      const result = await response.json();
      accessToken = result.data?.accessToken ?? null;

      return Boolean(accessToken);
    } catch {
      accessToken = null;
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  retry = true
): Promise<T> {
  const headers = new Headers(options.headers);

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });

  if (
    response.status === 401 &&
    retry &&
    !path.startsWith("/auth/login") &&
    !path.startsWith("/auth/register") &&
    !path.startsWith("/auth/refresh")
  ) {
    const refreshed = await refreshAccessToken();

    if (refreshed) {
      return apiRequest<T>(path, options, false);
    }
  }

  const result = (await response.json().catch(() => ({}))) as ApiResponse<T>;

  if (!response.ok || result.success === false) {
    throw new ApiError(
      result.message || `Request failed (${response.status})`,
      response.status
    );
  }

  return result.data as T;
}

export async function loginRequest(email: string, password: string) {
  const result = await apiRequest<{
    user: User;
    accessToken: string;
  }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  }, false);

  setAccessToken(result.accessToken);
  return result.user;
}

export async function registerRequest(input: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}) {
  const result = await apiRequest<{
    user: User;
    accessToken: string;
  }>("/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  }, false);

  setAccessToken(result.accessToken);
  return result.user;
}

export async function logoutRequest() {
  try {
    await apiRequest("/auth/logout", { method: "POST" }, false);
  } finally {
    setAccessToken(null);
  }
}

export type User = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
};

export type Organization = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  memberships: {
    id: string;
    role: string;
    joinedAt: string;
  }[];
  _count?: {
    memberships: number;
    projects: number;
  };
};

export type Project = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  startDate: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    milestones: number;
    tasks: number;
  };
};
