
import re
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright


STORE_SELECTORS = {
    "Amazon": [
        "#corePriceDisplay_desktop_feature_div .a-price .a-offscreen",
        ".apexPriceToPay .a-offscreen",
        "#priceblock_ourprice",
        "#priceblock_dealprice",
        "#apex-pricetopay-accessibility-label",
        ".a-price .a-offscreen",
    ],
    "Flipkart": [
        "div.v1zwn21n.v1zwn20",
        ".Nx9bqj.CxhGGd",
        "div._30jeq3._16Jk6d",
        "div.Nx9bqj",
    ],
}


def identify_store(url):
    hostname = urlparse(url).hostname

    if not hostname:
        raise ValueError("Invalid product URL")

    hostname = hostname.lower()

    if "amazon." in hostname or hostname == "amzn.in":
        return "Amazon"

    if "flipkart." in hostname:
        return "Flipkart"

    raise ValueError("Only Amazon and Flipkart are supported currently")


def extract_number(price_text):
    if not price_text:
        return None

    match = re.search(
        r"(?:₹|Rs\.?\s*)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)",
        price_text,
        re.IGNORECASE
    )

    if not match:
        return None

    return float(match.group(1).replace(",", ""))


def scrape_price(url):
    store = identify_store(url)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)

        try:
            page = browser.new_page()
            page.set_default_timeout(10000)

            page.goto(
                url,
                wait_until="domcontentloaded",
                timeout=60000
            )

            page.wait_for_timeout(3000)

            price = None

            # Try structured metadata first
            metadata_selectors = [
                'meta[property="product:price:amount"]',
                'meta[itemprop="price"]',
            ]

            for selector in metadata_selectors:
                element = page.locator(selector).first

                if element.count() > 0:
                    content = element.get_attribute("content")

                    if content:
                        price = extract_number(content)

                        if price:
                            break

            # Try store-specific selectors
            if price is None:
                for selector in STORE_SELECTORS[store]:
                    element = page.locator(selector).first

                    if element.count() > 0:
                        text = element.text_content()

                        price = extract_number(text)

                        if price:
                            break

            if price is None or price <= 0:
                raise ValueError(
                    f"Price not detected on {store}. "
                    "The page may have changed or blocked automated access."
                )

            return {
                "store": store,
                "url": page.url,
                "product_name": page.title(),
                "current_price": price,
                "status": "success"
            }

        finally:
            browser.close()


if __name__ == "__main__":

    test_url = "https://dl.flipkart.com/dl/u-s-polo-assn-printed-men-neck-blue-t-shirt/p/itm044d7c3cb9ef0?pid=TSHHFSFCGEWZZ8M9&lid=LSTTSHHFSFCGEWZZ8M9FKJYD9&marketplace=FLIPKART&store=clo/ash/ank/edy&srno=b_1_1&otracker=browse&fm=organic&iid=en_EwZKam-YErUa0oukD75sHhS8tw0g18uvtlh_1KKE7Zl0P3NQkxyQmI565TYla_r1vfC7cmBnvUB9m8qPYiMa8Ng0nAZFMrrGDKgJdZb26bSpPbm7PUlsIDmpwa-KKTz5&ppt=None&ppn=None&ssid=fvvvag40e80000001797087034795&ov_redirect=true&_refId=&_appId=CL"

    try:
        result = scrape_price(test_url)

        print("\nPricePulse Scraper Result")
        print("-------------------------")

        for key, value in result.items():
            print(f"{key}: {value}")

    except Exception as error:
        print("Scraping failed:", error)
