
import os
import smtplib

from email.message import EmailMessage
from dotenv import load_dotenv

load_dotenv()


def send_price_alert(
    recipient,
    product_name,
    store,
    current_price,
    target_price,
    product_url
):

    sender_email = os.getenv("EMAIL_ADDRESS")
    app_password = os.getenv("EMAIL_APP_PASSWORD")

    if not sender_email or not app_password:
        raise ValueError("Email credentials missing in .env file")

    message = EmailMessage()

    message["Subject"] = f"PricePulse Alert: {product_name} reached your target!"
    message["From"] = sender_email
    message["To"] = recipient

    message.set_content(f"""
Hello!

Good news! Your tracked product has reached your target price.

Product: {product_name}
Store: {store}

Current Price: Rs. {current_price}
Your Target Price: Rs. {target_price}

You can check the product here:
{product_url}

Happy Shopping!

PricePulse Team
""")

    with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:

        server.login(sender_email, app_password)

        server.send_message(message)

    print("Email alert sent successfully to:", recipient)
