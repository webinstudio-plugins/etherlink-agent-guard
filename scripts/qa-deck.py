import json
import os
from pathlib import Path
import fitz
from playwright.sync_api import sync_playwright

os.environ["CUDA_VISIBLE_DEVICES"] = ""
os.environ["OMP_NUM_THREADS"] = "2"

ROOT = Path(__file__).resolve().parent.parent
RELEASE_DIR = ROOT / "release"
HTML_PATH = RELEASE_DIR / "WebinStudio_EtherlinkAgentGuard_Grant_Deck.html"
PDF_PATH = RELEASE_DIR / "WebinStudio_EtherlinkAgentGuard_Grant_Deck.pdf"
QA_DIR = RELEASE_DIR / "qa_slides"
QA_DIR.mkdir(parents=True, exist_ok=True)

CHROME_EXE = r"C:\Program Files\Google\Chrome\Application\chrome.exe"


def main() -> None:
    if not HTML_PATH.exists():
        raise FileNotFoundError(f"Missing HTML deck: {HTML_PATH}")

    with sync_playwright() as p:
        launch_kwargs = {
            "headless": True,
            "args": [
                "--disable-gpu",
                "--disable-dev-shm-usage",
                "--no-sandbox",
                "--font-render-hinting=none",
            ],
        }
        if Path(CHROME_EXE).exists():
            launch_kwargs["executable_path"] = CHROME_EXE

        browser = p.chromium.launch(**launch_kwargs)
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.goto(HTML_PATH.as_uri(), wait_until="networkidle")
        page.emulate_media(media="print")

        # Measure DOM overflow on every single slide (strict 0/8 tolerance)
        overflow_report = page.evaluate(
            """() => {
                const slides = Array.from(document.querySelectorAll('section.slide'));
                return slides.map((el, idx) => {
                    const rect = el.getBoundingClientRect();
                    const scrollW = el.scrollWidth;
                    const clientW = el.clientWidth;
                    const scrollH = el.scrollHeight;
                    const clientH = el.clientHeight;
                    const bodyEl = el.querySelector('.slide-body');
                    const bodyOverflowH = bodyEl ? Math.max(0, bodyEl.scrollHeight - bodyEl.clientHeight) : 0;
                    const bodyOverflowW = bodyEl ? Math.max(0, bodyEl.scrollWidth - bodyEl.clientWidth) : 0;
                    const overflow = (scrollW > clientW + 1) || (scrollH > clientH + 1) || (bodyOverflowH > 1) || (bodyOverflowW > 1);
                    return {
                        slide: idx + 1,
                        width: Math.round(rect.width),
                        height: Math.round(rect.height),
                        scrollW,
                        clientW,
                        scrollH,
                        clientH,
                        bodyOverflowW,
                        bodyOverflowH,
                        overflow
                    };
                });
            }"""
        )

        # Render exact 1280x720 (13.333in x 7.5in) 16:9 print-ready PDF
        page.pdf(
            path=str(PDF_PATH),
            width="1280px",
            height="720px",
            print_background=True,
            prefer_css_page_size=True,
            margin={"top": "0px", "right": "0px", "bottom": "0px", "left": "0px"},
        )
        browser.close()

    # Inspect rendered PDF & rasterize all pages to PNG for visual QA
    doc = fitz.open(str(PDF_PATH))
    page_count = len(doc)
    pdf_size_bytes = PDF_PATH.stat().st_size
    pdf_size_mb = round(pdf_size_bytes / (1024 * 1024), 3)

    slide_pngs = []
    for i, pdf_page in enumerate(doc, start=1):
        pix = pdf_page.get_pixmap(dpi=150, alpha=False)
        out_png = QA_DIR / f"slide_{i:02d}.png"
        pix.save(str(out_png))
        slide_pngs.append(
            {
                "slide": i,
                "path": str(out_png),
                "widthPx": pix.width,
                "heightPx": pix.height,
            }
        )
    doc.close()

    overflow_count = sum(1 for r in overflow_report if r["overflow"])
    summary = {
        "status": "PASS" if (page_count == 8 and overflow_count == 0 and pdf_size_mb < 3.0) else "FAIL",
        "pdfPath": str(PDF_PATH),
        "pageCount": page_count,
        "pdfSizeBytes": pdf_size_bytes,
        "pdfSizeMb": pdf_size_mb,
        "overflowSlides": overflow_count,
        "slides": overflow_report,
        "renderedPngs": slide_pngs,
    }

    report_path = QA_DIR / "qa_report.json"
    report_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))

    if summary["status"] != "PASS":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
