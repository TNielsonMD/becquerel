import { getAssociationRules } from "./associations";
import { detectStudyTags, STUDY_CHECKLISTS } from "./studies";

export function retrieveRelevantKnowledge(report: string) {
  const studyTags = detectStudyTags(report);
  const checklist = [...new Set(studyTags.flatMap((tag) => STUDY_CHECKLISTS[tag]))];
  const associations = getAssociationRules(report);

  return {
    studyTags,
    checklist,
    associations: associations.map((rule) => ({
      key: rule.key,
      title: rule.title,
      associated: rule.associated,
    })),
  };
}
