import type { StoryTopicId } from "@/lib/story-topics";

/** Pastel capsule colors aligned with the editorial mockup (light mode). */
const TOPIC_PILL_CLASS: Partial<Record<StoryTopicId, string>> = {
  all: "topic-pill-slate",
  news: "topic-pill-slate",
  politics: "topic-pill-rose",
  economy: "topic-pill-amber",
  sports: "topic-pill-green",
  world: "topic-pill-blue",
  technology: "topic-pill-blue",
  health: "topic-pill-green",
  environment: "topic-pill-green",
  crime: "topic-pill-rose",
  education: "topic-pill-blue",
  entertainment: "topic-pill-amber",
  energy: "topic-pill-amber",
  opinion: "topic-pill-slate",
};

export function topicPillClass(topicId: StoryTopicId): string {
  return TOPIC_PILL_CLASS[topicId] ?? "topic-pill-slate";
}