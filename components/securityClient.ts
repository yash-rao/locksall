export async function securityRequest(action: string, fields: object = {}) {
  const response = await fetch("/api/security", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...fields }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Unable to verify your request.");
  return data;
}
