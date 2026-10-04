import type { CanonicalLearnTopic, LearnTopic, LearnTopicDescriptor } from "@/lib/types";
import { referencesFor } from "@/lib/references";
import { normalizeTopicKey } from "./topicKeys";

export function mergeTopic(descriptor: LearnTopicDescriptor, canonical: CanonicalLearnTopic, index: number): LearnTopic {
  const key = normalizeTopicKey(descriptor.topicKey);
  return {
    id: `topic-${index + 1}`,
    topicKey: key,
    title: canonical.title,
    associations: canonical.associations.map(finding => ({ finding, status: "review_if_relevant" })),
    imagingPearls: canonical.imagingPearls,
    mimics: canonical.mimics,
    managementImplications: canonical.managementImplications,
    boardPearl: canonical.boardPearl,
    references: referencesFor(key).slice(0, 2),
  };
}
