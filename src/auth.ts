export function getAuthHeaders(): Record<string, string> {
  const apiKey = process.env.WALLETAP_API_KEY;

  if (!apiKey) {
    throw new Error(
      "No authentication configured. Set the WALLETAP_API_KEY environment variable."
    );
  }

  return { "X-API-Key": apiKey };
}
