from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright


def check(page):
    page.goto(url)
    expect(page.locator("#head")).to_have_count(1)
    page.get_by_text("물 마시기", exact=True).click()
    expect(page.locator("#message")).to_contain_text("한 모금")
    with page.expect_download() as download:
        page.locator("#export").click()
    assert download.value.path().read_text() == '["water"]'
    page.get_by_role("button", name="대화하기").click()
    page.locator("#question").fill("스트레칭 추천해 줘")
    page.locator("#question").press("Enter")
    expect(page.locator("#message")).to_contain_text("어깨")
    page.get_by_role("button", name="다른 동작").click()
    expect(page.locator("#message")).to_contain_text("손목")
    page.locator("#eyes").check()
    page.locator("#drink").check()
    expect(page.locator("#waterStatus")).to_contain_text("분 뒤")
    page.locator("#eyes").uncheck()
    page.locator("#drink").uncheck()
    page.locator("#start").click()
    expect(page.locator("#timerState")).to_have_text("집중 중")
    page.locator("#reset").click()
    expect(page.locator("#count")).to_have_text("50:00")
    page.locator("#file").set_input_files("docs/sample.csv")
    expect(page.locator(".entry")).to_have_count(3)
    page.get_by_label("점심 산책 삭제").click()
    expect(page.locator(".entry")).to_have_count(2)
    page.locator("#camera").click()
    expect(page.locator("#status")).to_contain_text("카메라 권한")
    for width in (360, 768, 1280):
        page.set_viewport_size({"width": width, "height": 850})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


if __name__ == "__main__":
    handler = partial(SimpleHTTPRequestHandler, directory=str(Path(".").resolve()))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as engine:
        url = f"http://127.0.0.1:{server.server_port}/"
        Thread(target=server.serve_forever, daemon=True).start()
        browser = engine.chromium.launch()
        page = browser.new_page()
        page.add_init_script("""
            Object.defineProperty(navigator, 'mediaDevices', {
              value: {getUserMedia: async () => {throw new DOMException('Denied', 'NotAllowedError')}}
            });
        """)
        try:
            check(page)
        finally:
            browser.close()
            server.shutdown()
