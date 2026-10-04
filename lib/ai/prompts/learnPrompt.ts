export const LEARN_PROMPT = `You create canonical, reusable radiology learning objects for a professional radiology knowledge repository.

The input contains only generic topic descriptors. It does not contain a patient report.

For each requested topic:
- preserve the exact topicKey supplied
- provide generic educational content that can be reused for any future case
- include high-yield associated findings
- include 2-4 concise imaging pearls
- include important mimics only when useful
- include brief management implications only when radiologically relevant
- include one board pearl when useful
- do not mention a patient or case
- do not invent citations or URLs; references are attached separately by the application
- do not pad the output with generic prose

This repository is meant to become a cache. Quality, stability, and reusability matter more than conversational style.`;
