export type FeedbackInput = {
  feedbackId: string;
  feedbackKey: string;
  findingKey: string;
  associationKey: string;
  studyTags: string[];
  priority: "high" | "medium" | "low";
  action: "shown" | "vote";
  feedback?: "useful" | "not_useful";
};

export function buildFeedbackRow(userId: string, input: FeedbackInput) {
  return {
    id: input.feedbackId,
    user_id: userId,
    surface: "second_look",
    feedback_key: input.feedbackKey,
    finding_key: input.findingKey,
    association_key: input.associationKey,
    study_tags: input.studyTags,
    priority: input.priority,
    ...(input.action === "vote" ? { feedback: input.feedback, feedback_at: new Date().toISOString() } : {}),
  };
}
