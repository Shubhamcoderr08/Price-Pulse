
from scraper import scrape_price

from sheets_manager import (
    get_active_products,
    update_current_price,
    add_price_history,
    update_lowest_price,
    mark_alert_sent
)

from email_alert import send_price_alert


def to_number(value):
    """Convert a price value into a positive float."""

    if value is None:
        raise ValueError("Price is missing")

    cleaned = str(value).replace(",", "").replace("₹", "").strip()
    price = float(cleaned)

    if price <= 0:
        raise ValueError("Price must be greater than zero")

    return price


def monitor_product(product):
    """Monitor one product and update its price information."""

    tracking_id = product["tracking_id"]
    product_name = product["product_name"]
    store = product["store"]
    url = product["url"]
    row_number = product["_row_number"]

    print("\n---------------------------------------")
    print("Product:", product_name)
    print("Store:", store)
    print("Tracking ID:", tracking_id)
    print("Checking latest price...")

    # Validate target price before scraping
    try:
        target_price = to_number(product["target_price"])
    except (ValueError, TypeError) as error:
        print("Invalid target price:", error)
        return

    # Scrape the latest price
    try:
        result = scrape_price(url)

        if not result or result.get("status") != "success":
            print("Scraping failed. Existing price will be retained.")
            return

        latest_price = to_number(result.get("current_price"))

    except Exception as error:
        print("Scraping error:", error)
        return

    print("Latest price:", latest_price)
    print("Target price:", target_price)

    # Update current price
    try:
        update_current_price(row_number, latest_price)
        print("Current price updated in Google Sheets.")
    except Exception as error:
        print("Could not update current price:", error)
        return

    # Save price history
    try:
        add_price_history(
            tracking_id,
            store,
            latest_price
        )
        print("Price history saved.")
    except Exception as error:
        print("Could not save price history:", error)

    # Update historical lowest price
    try:
        previous_low = product.get("lowest_recorded")

        try:
            previous_low = to_number(previous_low)
        except (ValueError, TypeError):
            previous_low = None

        lowest_price = update_lowest_price(
            row_number,
            previous_low,
            latest_price
        )

        print("Lowest recorded price:", lowest_price)

    except Exception as error:
        print("Could not update lowest price:", error)

    # Check whether target price has been reached
    if latest_price > target_price:
        print("Target price not reached yet.")
        return

    print("TARGET PRICE REACHED!")

    # Prevent duplicate alerts
    alert_status = str(
        product.get("alert_sent", "")
    ).strip().lower()

    if alert_status in ("true", "yes", "1"):
        print("Alert already sent. Skipping duplicate email.")
        return

    # Send target-price notification
    try:
        send_price_alert(
            recipient=product["user_email"],
            product_name=product_name,
            store=store,
            current_price=latest_price,
            target_price=target_price,
            product_url=url
        )

        # Mark alert only after successful email delivery
        mark_alert_sent(row_number)

        print("Email alert sent and recorded successfully.")

    except Exception as error:
        print("Email notification failed:", error)
        print("The alert can be retried during the next monitoring run.")


def monitor_products():

    print("\n=======================================")
    print("          PRICEPULSE MONITOR")
    print("=======================================")

    try:
        products = get_active_products()
    except Exception as error:
        print("Could not read products from Google Sheets:", error)
        return

    print("Active products found:", len(products))

    if not products:
        print("No active products to monitor.")
        return

    successful_checks = 0

    for product in products:
        try:
            monitor_product(product)
            successful_checks += 1
        except Exception as error:
            print(
                "Unexpected error for product",
                product.get("product_name", "Unknown"),
                ":",
                error
            )
            continue

    print("\n=======================================")
    print("Monitoring run completed.")
    print("Products processed:", successful_checks, "/", len(products))
    print("=======================================")


if __name__ == "__main__":
    monitor_products()
