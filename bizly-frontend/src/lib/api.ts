// Calls the Go API through this site's own origin: Next rewrites /api/* to the API (next.config.ts).
// The session lives in an HttpOnly cookie set by the API: scripts here never see the token, and the
// browser sends the cookie by itself on same-origin requests.
export async function apiFetch(endpoint: string, options: RequestInit = {}) {
  const path = endpoint.startsWith("/") ? endpoint : `/${endpoint}`

  const response = await fetch(path, {
    ...options,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  })

  // a dashboard call without a valid session (logged out, password changed elsewhere, removed from the team)
  // (full reloads on purpose: apiFetch runs outside React, and they drop all signed-in state)
  if (response.status === 401 && typeof window !== "undefined" && window.location.pathname.startsWith("/dashboard")) {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/login"
  }
  // a team member while the business is on the Free plan (one person): only the owner keeps working
  if (response.status === 403 && typeof window !== "undefined" && window.location.pathname.startsWith("/dashboard")) {
    const body = await response.clone().json().catch(() => null)
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (body?.code === "auth.team_paused") window.location.href = "/paused"
  }

  return response
}

// Ends this device's session (the API clears the cookie). Best effort: the redirect happens anyway.
export async function logout() {
  await fetch("/api/v1/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {})
}
