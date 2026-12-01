export async function gameRequest(path, options = {}) {
  // Remove trailing slashes so Vercel routes API requests correctly.
  const url = `/api/game-sessions${path}`.replace(/\/+$/, "");

  const response = await fetch(url, {
    credentials: "include",
    ...options,
  });

  const text = await response.text();

  let data;

  try {
    data = JSON.parse(text);
  } catch {
    const error = new Error(
      `API returned an invalid or empty response (HTTP ${response.status}).`
    );

    error.status = response.status;
    throw error;
  }

  if (!response.ok) {
    const error = new Error(data.message || "Request failed");
    error.status = response.status;
    throw error;
  }

  return data;
}

export function gamePost(path, body = {}) {
  return gameRequest(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}