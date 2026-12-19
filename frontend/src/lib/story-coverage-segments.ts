import type { Story } from "@/lib/demo-data";
import { coverageCounts } from "@/lib/coverage";
import {
  PERSPECTIVE_META,
  perspectiveSegmentStyle,
  spectrumCopy,
  spectrumOrder,
} from "@/lib/perspectives";
import {
  REPORTING_TONE_META,
  REPORTING_TONE_ORDER,
  reportingCounts,
  type ReportingToneCopy,
} from "@/lib/reporting-spectrum";
import { coverageSpectrumModeForStory } from "@/lib/story-topics";

export type StoryCoverageSegment = {
  id: string;
  width: number;
  label: string;
  tooltip: string;
  labelBn: string;
  labelEn: string;
  count: number;
  fill: string;
  textColor: string;
};

function coveragePercent(count: number, total: number): number {
  return (count / total) * 100;
}

export function formatCoveragePercent(count: number, total: number): string {
  const pct = coveragePercent(count, total);
  if (pct > 0 && pct < 1) return "<1%";
  return `${Math.round(pct)}%`;
}

const HOVER_CONTEXT_BN = "এই সংবাদ";

function segmentLabelText(
  copy: Pick<ReportingToneCopy, "labelBn" | "shortLabelBn">,
  count: number,
  total: number,
  widthPct: number,
): string {
  const pct = formatCoveragePercent(count, total);
  if (widthPct < 18) return pct;
  if (widthPct < 32) return `${copy.shortLabelBn} ${pct}`;
  return `${copy.labelBn} ${pct}`;
}

function sourceTooltip(labelBn: string, count: number, total: number): string {
  return `${HOVER_CONTEXT_BN} · ${labelBn} · ${formatCoveragePercent(count, total)} · ${count} source${count === 1 ? "" : "s"}`;
}

function politicalSegments(story: Story, total: number): StoryCoverageSegment[] {
  const counts = coverageCounts(story);
  return spectrumOrder("government")
    .filter((perspective) => counts[perspective] > 0)
    .map((perspective) => {
      const count = counts[perspective];
      const width = coveragePercent(count, total);
      const copy = spectrumCopy(perspective, "government");
      const style = perspectiveSegmentStyle(PERSPECTIVE_META[perspective].color);
      return {
        id: perspective,
        width,
        label: segmentLabelText(copy, count, total, width),
        tooltip: sourceTooltip(copy.labelBn, count, total),
        labelBn: copy.labelBn,
        labelEn: copy.labelEn,
        count,
        fill: style.backgroundColor,
        textColor: style.color,
      };
    });
}

function reportingSegments(story: Story, total: number): StoryCoverageSegment[] {
  const counts = reportingCounts(story);
  return REPORTING_TONE_ORDER.filter((tone) => counts[tone] > 0).map((tone) => {
    const count = counts[tone];
    const width = coveragePercent(count, total);
    const copy = REPORTING_TONE_META[tone];
    const style = perspectiveSegmentStyle(copy.color);
    return {
      id: tone,
      width,
      label: segmentLabelText(copy, count, total, width),
      tooltip: sourceTooltip(copy.labelBn, count, total),
      labelBn: copy.labelBn,
      labelEn: copy.labelEn,
      count,
      fill: style.backgroundColor,
      textColor: style.color,
    };
  });
}

export function coverageSegmentsForStory(story: Story): StoryCoverageSegment[] {
  const total = story.articles.length || 1;
  const mode = coverageSpectrumModeForStory(story);
  return mode === "reporting" ? reportingSegments(story, total) : politicalSegments(story, total);
}