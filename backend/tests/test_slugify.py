from app.services.rss_ingestion import slugify


def test_slugify_bengali_keeps_words_intact() -> None:
    title = "আইপিএল নিলামে যুক্তরাষ্ট্রেরও ক্রিকেটার আছেন, বাংলাদেশের কেউ নেই"
    slug = slugify(title)
    assert "আইপ-এল" not in slug
    assert slug.startswith("আইপিএল")


def test_slugify_english_headline() -> None:
    assert slugify("Government raises fuel prices") == "government-raises-fuel-prices"