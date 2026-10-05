export function becqiConfiguration() {
  const model = process.env.OPENAI_BECQI_MODEL?.trim() || "gpt-6.1-sol";
  const effort = process.env.OPENAI_BECQI_REASONING || "medium";
  if (!["low", "medium", "high", "xhigh", "max"].includes(effort)) throw new Error("Invalid Becqi reasoning configuration.");
  return { model, reasoningEffort: effort as "low" | "medium" | "high" | "xhigh" | "max" };
}
