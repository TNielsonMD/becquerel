import type { CanonicalLearnTopic, LearnTopicDescriptor } from "@/lib/types";

export function buildMockCanonicalTopics(topics: LearnTopicDescriptor[]): CanonicalLearnTopic[] {
  return topics.map((topic) => ({
    topicKey: topic.topicKey,
    title: topic.title,
    associations: [],
    imagingPearls: [
      `${topic.title}: review the characteristic imaging pattern and the highest-yield associated findings.`,
      `Use the report context to separate expected associated findings from true complications.`,
    ],
    mimics: [],
    managementImplications: [],
    boardPearl: `Know the classic imaging associations of ${topic.title.toLowerCase()} and actively check for the ones that change management.`,
  }));
}
