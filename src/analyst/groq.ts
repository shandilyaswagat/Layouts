import { validate, type Decision, type Plan } from "./analyst.ts";
import type { Column } from "./schema.ts";

export async function askGroq(
  key: string,
  question: string,
  columns: Column[],
  before: Plan | undefined,
  signal: AbortSignal,
): Promise<Decision> {
  const prior = before && { ...before, value: undefined };
  try {
    const response = await fetch("/api/analyst", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + key,
      },
      body: JSON.stringify({
        question,
        columns: columns.map(({ name, type }) => ({ name, type })),
        prior,
      }),
    });
    if (response.status === 401 || response.status === 403)
      return {
        message:
          "Groq access denied. Check your key and model access, or switch to local mode.",
      };
    if (response.status === 429)
      return {
        message:
          "Groq’s rate limit was reached. Try again later or switch to local mode.",
      };
    if (!response.ok) throw Error();
    const { supported, ...plan } = await response.json();
    if (supported !== true)
      return {
        message:
          "Try one measure and one grouping, such as a total by category.",
      };
    if (plan.filter === -2 && before && before.filter >= 0) {
      plan.filter = before.filter;
      plan.value = before.value;
    } else if (
      plan.filter >= 0 &&
      !question.toLowerCase().includes(plan.value.toLowerCase())
    ) {
      throw Error();
    }
    return { plan: validate(plan, columns) };
  } catch {
    return {
      message:
        "Couldn’t get a valid Groq calculation. Try again or switch to local mode.",
    };
  }
}
