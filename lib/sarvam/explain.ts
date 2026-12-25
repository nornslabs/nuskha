export type Explanation = Record<string, unknown>;

// TODO: Call sarvam-105b and validate the structured JSON response.
export async function explain(_input: unknown): Promise<Explanation> {
  throw new Error('TODO: implement Sarvam explanation');
}
