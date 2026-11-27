"""Check real behavior in Chromium using only files on disk."""
from pathlib import Path
import json

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
ENTRY = (ROOT / "app/index.html").as_uri()


def open_ledger(browser, width, height):
    context = browser.new_context(viewport={"width": width, "height": height}, offline=True)
    page = context.new_page()
    traffic, errors = [], []
    page.on("request", lambda request: traffic.append(request.url))
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(ENTRY)
    expect(page.get_by_role("heading", name="Overview")).to_be_visible()
    return context, page, traffic, errors


def navigate(page, name):
    page.get_by_role("navigation").get_by_role("link", name=name, exact=True).click()
    expect(page.get_by_role("heading", name=name, exact=True, level=1)).to_be_visible()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=CHROME)
    context, page, traffic, errors = open_ledger(browser, 1280, 930)
    expect(page.get_by_text("$4,044.50", exact=True)).to_be_visible()
    page.screenshot(path=ROOT / "screenshots/overview-desktop.png", full_page=True)

    page.get_by_role("button", name="Add transaction").click()
    editor = page.get_by_role("dialog")
    editor.get_by_label("Description").fill("Bicycle service")
    editor.get_by_label("Amount in USD").fill("21.35")
    editor.get_by_label("Category").select_option("Transport")
    editor.get_by_role("button", name="Save transaction").click()
    expect(page.get_by_text("$4,023.15", exact=True)).to_be_visible()

    navigate(page, "Transactions")
    page.get_by_label("Find a description").fill("Bicycle")
    expect(page.get_by_text("November rent", exact=True)).to_have_count(0)
    page.get_by_role("button", name="Edit", exact=True).click()
    editor.get_by_label("Amount in USD").fill("24.00")
    editor.get_by_role("button", name="Save transaction").click()
    page.reload()
    expect(page.get_by_text("Bicycle service", exact=True)).to_be_visible()
    expect(page.get_by_text("−$24.00", exact=True)).to_be_visible()
    page.screenshot(path=ROOT / "screenshots/transactions-desktop.png", full_page=True)
    page.once("dialog", lambda dialog: dialog.accept())
    page.get_by_role("listitem").filter(has_text="Bicycle service").get_by_role("button", name="Delete").click()
    expect(page.get_by_text("Bicycle service", exact=True)).to_have_count(0)

    navigate(page, "Budget")
    page.get_by_label("Groceries limit").fill("100.00")
    page.get_by_role("button", name="Save limits").click()
    expect(page.get_by_text("$82.50 over")).to_be_visible()

    navigate(page, "Shared bills")
    page.locator("#bill-form").get_by_label("Description").fill("Shared broadband")
    page.locator("#bill-form").get_by_label("Amount in USD").fill("73.19")
    page.get_by_role("button", name="Add bill").click()
    row = page.get_by_role("listitem").filter(has_text="Shared broadband")
    expect(row).to_contain_text("$36.59")
    row.get_by_role("button", name="Mark paid").click()
    expect(row.get_by_text("Paid by Morgan", exact=False)).to_be_visible()
    row.get_by_role("button", name="Settle share").click()
    expect(row).to_contain_text("Settled")
    navigate(page, "Overview")
    expect(page.get_by_text("$3,971.31", exact=True)).to_be_visible()

    navigate(page, "Data")
    with page.expect_download() as download:
        page.get_by_role("button", name="Export JSON").click()
    assert download.value.suggested_filename == "household-ledger.json"
    page.get_by_label("Import a JSON backup").set_input_files(
        {"name": "bad.json", "mimeType": "application/json", "buffer": b"{}"}
    )
    expect(page.get_by_role("status")).to_contain_text("current ledger was kept")
    assert not errors, errors
    assert all(url.startswith("file:") for url in traffic), traffic
    context.close()

    context, page, traffic, errors = open_ledger(browser, 390, 844)
    assert page.locator("html").evaluate("(node) => node.scrollWidth") <= 390
    page.screenshot(path=ROOT / "screenshots/overview-mobile.png", full_page=True)
    navigate(page, "Shared bills")
    assert page.locator("html").evaluate("(node) => node.scrollWidth") <= 390
    page.screenshot(path=ROOT / "screenshots/shared-bills-mobile.png", full_page=True)
    assert not errors and all(url.startswith("file:") for url in traffic)
    context.close()
    context, page, traffic, errors = open_ledger(browser, 320, 780)
    for section in ("Transactions", "Budget", "Shared bills", "Data", "Overview"):
        navigate(page, section)
        assert page.locator("html").evaluate("(node) => node.scrollWidth") <= 320, section
    assert not errors and all(url.startswith("file:") for url in traffic)
    context.close()
    for stored in ("null", "{}", "{"):
        context = browser.new_context(viewport={"width": 390, "height": 844}, offline=True)
        context.add_init_script(
            "localStorage.setItem('household-ledger-v1', " + json.dumps(stored) + ");"
        )
        page = context.new_page()
        page_errors = []
        page.on("pageerror", lambda error: page_errors.append(str(error)))
        page.goto(ENTRY)
        expect(page.get_by_text("$4,044.50", exact=True)).to_be_visible()
        expect(page.get_by_role("status")).to_contain_text("stored data has been kept")
        page.get_by_role("button", name="Add transaction").click()
        dialog = page.get_by_role("dialog")
        dialog.get_by_label("Description").fill("Temporary recovery expense")
        dialog.get_by_label("Amount in USD").fill("1.00")
        dialog.get_by_role("button", name="Save transaction").click()
        expect(page.get_by_role("status")).to_contain_text("Changes are temporary")
        assert page.evaluate("localStorage.getItem('household-ledger-v1')") == stored
        navigate(page, "Data")
        page.once("dialog", lambda dialog: dialog.accept())
        empty_backup = {"entries": [], "bills": [], "limits": {}}
        page.get_by_label("Import a JSON backup").set_input_files({
            "name": "recovered.json", "mimeType": "application/json",
            "buffer": json.dumps(empty_backup).encode(),
        })
        expect(page.get_by_role("status")).to_contain_text("Backup imported")
        assert json.loads(page.evaluate("localStorage.getItem('household-ledger-v1')")) == empty_backup
        assert not page_errors, page_errors
        context.close()

    context, page, traffic, errors = open_ledger(browser, 1280, 930)
    navigate(page, "Data")
    income = {"id": "income", "label": "Example salary", "date": "2026-11-02",
              "type": "income", "category": "Income", "amount": 10000}
    invalid_date = {"entries": [{**income, "date": "2026-02-31"}], "bills": [], "limits": {}}
    duplicate_id = {"entries": [income], "limits": {}, "bills": [{
        "id": "income", "label": "Example broadband", "date": "2026-11-03", "amount": 1000,
        "payer": "Alex", "category": "Utilities", "paid": False, "settled": False,
    }]}
    for name, backup in (("bad-date", invalid_date), ("duplicate-id", duplicate_id)):
        page.get_by_label("Import a JSON backup").set_input_files({
            "name": name + ".json", "mimeType": "application/json",
            "buffer": json.dumps(backup).encode(),
        })
        expect(page.get_by_role("status")).to_contain_text("current ledger was kept")
        assert page.evaluate("localStorage.getItem('household-ledger-v1')") is None
    navigate(page, "Overview")
    expect(page.get_by_text("$4,044.50", exact=True)).to_be_visible()
    assert not errors and all(url.startswith("file:") for url in traffic)
    context.close()
    browser.close()
print("PASS: offline desktop/mobile, add/edit/delete, filters, reload persistence, limits, shared bills, backup, four screenshots.")
print("PASS: corrupt storage recovery preserves original data; confirmed import recovers saving; invalid dates and colliding IDs are rejected.")
