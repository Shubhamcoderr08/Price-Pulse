
import gspread
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo

# Project paths
BASE_DIR = Path(__file__).resolve().parent.parent
CREDENTIALS_FILE = BASE_DIR / "credentials.json"

# Google Sheets configuration
SPREADSHEET_NAME = "PricePulse_DB"

WATCHLIST_NAME = "Watchlist"
HISTORY_NAME = "Price_History"

def connect_to_sheets():
    """Connect to Google Sheets using the service account."""

    if not CREDENTIALS_FILE.exists():
        raise FileNotFoundError(
            f"Credentials file not found: {CREDENTIALS_FILE}"
        )

    client = gspread.service_account(
        filename=str(CREDENTIALS_FILE)
    )

    spreadsheet = client.open(SPREADSHEET_NAME)

    watchlist = spreadsheet.worksheet(WATCHLIST_NAME)
    history = spreadsheet.worksheet(HISTORY_NAME)

    return watchlist, history

def get_active_products():
    """Read all active products from Watchlist."""

    watchlist, _ = connect_to_sheets()

    records = watchlist.get_all_records()

    active_products = []

    for row_number, product in enumerate(records, start=2):

        if str(product.get("status", "")).strip().lower() == "active":

            product["_row_number"] = row_number

            active_products.append(product)

    return active_products

def update_current_price(row_number, new_price):
    """Update the current price in Watchlist."""

    watchlist, _ = connect_to_sheets()

    watchlist.update_cell(
        row_number,
        6,
        new_price
    )

def add_price_history(tracking_id, store, price):
    """Append a new price observation to Price_History."""

    _, history = connect_to_sheets()

    timestamp = datetime.now(
        ZoneInfo("Asia/Kolkata")
    ).strftime("%Y-%m-%d %H:%M:%S")

    history.append_row(
        [
            timestamp,
            tracking_id,
            store,
            price
        ],
        value_input_option="USER_ENTERED"
    )

def update_lowest_price(row_number, previous_low, new_price):
    """Update lowest_recorded only when a new low is found."""

    watchlist, _ = connect_to_sheets()

    if previous_low is None or previous_low <= 0:
        lowest_price = new_price
    else:
        lowest_price = min(float(previous_low), float(new_price))

    watchlist.update_cell(
        row_number,
        8,
        lowest_price
    )

    return lowest_price

if __name__ == "__main__":

    print("Connecting to PricePulse Google Sheets...")

    products = get_active_products()

    print(f"\nActive products found: {len(products)}")

    for product in products:

        print("\n-----------------------------")
        print("Tracking ID:", product["tracking_id"])
        print("Product:", product["product_name"])
        print("Store:", product["store"])
        print("Current price:", product["current_price"])
        print("Target price:", product["target_price"])
        print("Sheet row:", product["_row_number"])




def mark_alert_sent(row_number):
    """Mark that the target-price alert has been sent."""

    watchlist, _ = connect_to_sheets()

    timestamp = datetime.now(
        ZoneInfo("Asia/Kolkata")
    ).strftime("%Y-%m-%d %H:%M:%S")

    watchlist.update(
        range_name=f"J{row_number}:K{row_number}",
        values=[["TRUE", timestamp]]
    )



