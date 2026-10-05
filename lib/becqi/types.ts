export type BecqiSource = { title: string; url?: string; doi?: string; journal?: string; publicationYear?: number; sourceType?: "paper" | "guideline" | "website"; librarySource?: "radiographics" | "radiopaedia" | "acr" | "paper"; sourceId?: string };
export type BecqiTopic = { topicKey: string; title: string };
export type BecqiMessage = { id: string; role: "user" | "assistant"; content: string; createdAt: string; caseContextId?: string; caseContextVersion?: number; status?: "complete" | "streaming" | "interrupted" | "failed"; sources?: BecqiSource[]; topics?: BecqiTopic[] };
export type BecqiStreamEvent = { type: "delta"; text: string } | { type: "resources"; sources: BecqiSource[]; topics: BecqiTopic[] } | { type: "done" } | { type: "error"; code: string; message: string };
