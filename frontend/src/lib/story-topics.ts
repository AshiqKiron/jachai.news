import type { Story } from "@/lib/demo-data";
import type { CoverageSpectrumMode } from "@/lib/perspectives";

/** Home feed topic filter ids (distinct from subscription matrix "category" rows). */
export type StoryTopicId =
  | "all"
  | "news"
  | "economy"
  | "politics"
  | "environment"
  | "sports"
  | "world"
  | "crime"
  | "education"
  | "technology"
  | "entertainment"
  | "health"
  | "energy"
  | "opinion";

const STORY_TOPIC_IDS: StoryTopicId[] = [
  "all",
  "news",
  "economy",
  "politics",
  "environment",
  "sports",
  "world",
  "crime",
  "education",
  "technology",
  "entertainment",
  "health",
  "energy",
  "opinion",
];

export function parseStoryTopicId(value: string | null | undefined): StoryTopicId | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  return STORY_TOPIC_IDS.includes(normalized as StoryTopicId)
    ? (normalized as StoryTopicId)
    : null;
}

export type StoryTopic = {
  id: Exclude<StoryTopicId, "all">;
  labelEn: string;
  labelBn: string;
  /** Matches `Story.category` (English), case-insensitive. */
  categoryKeys: string[];
};

export const HOME_STORY_TOPICS: StoryTopic[] = [
  {
    id: "news",
    labelEn: "News",
    labelBn: "সংবাদ",
    categoryKeys: ["News", "General"],
  },
  {
    id: "economy",
    labelEn: "Economy",
    labelBn: "অর্থনীতি",
    categoryKeys: ["Economy", "Business", "Finance"],
  },
  {
    id: "politics",
    labelEn: "Politics",
    labelBn: "রাজনীতি",
    categoryKeys: ["Politics", "Election"],
  },
  {
    id: "environment",
    labelEn: "Environment",
    labelBn: "পরিবেশ",
    categoryKeys: ["Environment", "Climate"],
  },
  {
    id: "sports",
    labelEn: "Sports",
    labelBn: "খেলা",
    categoryKeys: ["Sports"],
  },
  {
    id: "world",
    labelEn: "World",
    labelBn: "আন্তর্জাতিক",
    categoryKeys: ["World", "International", "Foreign Affairs"],
  },
  {
    id: "crime",
    labelEn: "Crime",
    labelBn: "অপরাধ",
    categoryKeys: ["Crime", "Court", "Law"],
  },
  {
    id: "education",
    labelEn: "Education",
    labelBn: "শিক্ষা",
    categoryKeys: ["Education", "Campus"],
  },
  {
    id: "technology",
    labelEn: "Technology",
    labelBn: "প্রযুক্তি",
    categoryKeys: ["Technology", "Tech", "Science"],
  },
  {
    id: "entertainment",
    labelEn: "Entertainment",
    labelBn: "বিনোদন",
    categoryKeys: ["Entertainment", "Showtime"],
  },
  {
    id: "health",
    labelEn: "Health",
    labelBn: "স্বাস্থ্য",
    categoryKeys: ["Health"],
  },
  {
    id: "energy",
    labelEn: "Energy",
    labelBn: "জ্বালানি",
    categoryKeys: ["Energy"],
  },
  {
    id: "opinion",
    labelEn: "Opinion",
    labelBn: "মতামত",
    categoryKeys: ["Opinion", "Editorial"],
  },
];

const TOPIC_BY_CATEGORY = new Map<string, Exclude<StoryTopicId, "all">>();

for (const topic of HOME_STORY_TOPICS) {
  for (const key of topic.categoryKeys) {
    TOPIC_BY_CATEGORY.set(key.toLowerCase(), topic.id);
  }
}

export function isPoliticalStory(story: Pick<Story, "category" | "categoryBn">): boolean {
  return topicIdForStory(story as Story) === "politics";
}

/** Politics uses for / against government. Other topics use clickbait, mixed, factual, and rumor. */
export function coverageSpectrumModeForStory(
  story: Pick<Story, "category" | "categoryBn">,
): CoverageSpectrumMode {
  return isPoliticalStory(story) ? "government" : "reporting";
}

export function topicIdForStory(story: Story): Exclude<StoryTopicId, "all"> {
  const fromCategory = TOPIC_BY_CATEGORY.get(story.category.trim().toLowerCase());
  if (fromCategory) return fromCategory;
  const fromBn = HOME_STORY_TOPICS.find((t) => t.labelBn === story.categoryBn.trim())?.id;
  return fromBn ?? "news";
}

export function topicMetaForStory(story: Story): StoryTopic {
  const id = topicIdForStory(story);
  return HOME_STORY_TOPICS.find((t) => t.id === id) ?? HOME_STORY_TOPICS[0]!;
}

export function storyMatchesTopic(story: Story, topicId: StoryTopicId): boolean {
  if (topicId === "all") return true;
  return topicIdForStory(story) === topicId;
}

/** Topic chips to show: always "all", then topics that appear in the current story list. */
export function visibleTopicIdsForStories(stories: Story[]): StoryTopicId[] {
  const present = new Set<StoryTopicId>();
  for (const story of stories) {
    present.add(topicIdForStory(story));
  }
  const ordered = HOME_STORY_TOPICS.map((t) => t.id).filter((id) => present.has(id));
  return ["all", ...ordered];
}
