from app.services.article_enrichment import assess_rumor_coverage, infer_story_topic


def test_assess_rumor_bengali_keyword() -> None:
    assessment = assess_rumor_coverage("শিরোনাম", "সূত্র বলছে কিছু ঘটেছে")
    assert assessment.is_rumor is True
    assert assessment.reason == "keyword"


def test_infer_story_topic_sports_from_feed_url() -> None:
    guess = infer_story_topic(
        title="টিম জিতেছে",
        section=None,
        tags=(),
        feed_url="https://www.thedailystar.net/sports/rss.xml",
    )
    assert guess.topic_id == "sports"
    assert guess.category == "Sports"


def test_infer_story_topic_uses_rss_section_before_title() -> None:
    guess = infer_story_topic(
        title="মন্ত্রী বললেন",
        section="আন্তর্জাতিক",
        tags=("বিশ্ব সংবাদ",),
        feed_url=None,
    )
    assert guess.topic_id == "world"
    assert guess.category_bn == "আন্তর্জাতিক"


def test_infer_story_topic_section_labels() -> None:
    cases = [
        ("law-courts", "crime"),
        ("Showtime", "entertainment"),
        ("education", "education"),
        ("ব্যাংক", "economy"),
        ("আবহাওয়া", "environment"),
        ("Opinion", "opinion"),
        ("স্বাস্থ্য", "health"),
    ]
    for section, topic_id in cases:
        guess = infer_story_topic(title="শিরোনাম", section=section, tags=(), feed_url=None)
        assert guess.topic_id == topic_id, section


def test_infer_story_topic_university_is_not_world() -> None:
    guess = infer_story_topic(
        title="ঢাকা বিশ্ববিদ্যালয়ে ভর্তি পরীক্ষা",
        section=None,
        tags=(),
        feed_url=None,
    )
    assert guess.topic_id == "education"


def test_infer_story_topic_tech_section_feed() -> None:
    guess = infer_story_topic(
        title="নতুন অ্যাপ",
        section=None,
        tags=(),
        feed_url="https://www.thedailystar.net/tech-startup/rss.xml",
    )
    assert guess.topic_id == "technology"
