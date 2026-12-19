import { StoryCoverageSidebarBars } from "@/components/StoryCoverageSidebarBars";
import { StoryRelatedStories } from "@/components/StoryRelatedStories";
import type { Story } from "@/lib/demo-data";

type Props = {
  story: Story;
};

export function StoryDetailSidebar({ story }: Props) {
  return (
    <div className="space-y-6">
      <StoryCoverageSidebarBars story={story} />
      <StoryRelatedStories story={story} />
    </div>
  );
}