
const productName = document.getElementById("productName");
const productUrl = document.getElementById("productUrl");
const currentPrice = document.getElementById("currentPrice");
const targetPrice = document.getElementById("targetPrice");
const userEmail = document.getElementById("userEmail");
const trackBtn = document.getElementById("trackBtn");
const status = document.getElementById("status");

const WEBHOOK_URL =
  "https://shubham-pricepulse.app.n8n.cloud/webhook/pricepulse-track";

let activeTab = null;
let detectedStore = "Unknown";

function extractProductDetails() {
  const hostname = window.location.hostname.toLowerCase();

  let store = "Unknown";
  let priceSelectors = [];

  if (hostname.includes("amazon.") || hostname === "amzn.in") {
    store = "Amazon";

    priceSelectors = [
      ".a-price .a-offscreen",
      "#priceblock_ourprice",
      "#priceblock_dealprice",
      ".apexPriceToPay .a-offscreen",
    ];
  } else if (hostname.includes("flipkart.")) {
    store = "Flipkart";

    priceSelectors = [
      "div.v1zwn21n.v1zwn20",
      ".Nx9bqj.CxhGGd",
      "div._30jeq3._16Jk6d",
      "div.Nx9bqj",
    ];
  }

  // Try structured metadata first
  const metaPrice =
    document.querySelector('meta[property="product:price:amount"]')?.content ||
    document.querySelector('meta[itemprop="price"]')?.content;

  let priceText = metaPrice || "";

  // Try store-specific selectors
  if (!priceText) {
    for (const selector of priceSelectors) {
      const element = document.querySelector(selector);

      if (element) {
        priceText =
          element.getAttribute("content") ||
          element.innerText ||
          element.textContent;

        if (priceText) break;
      }
    }
  }

  // Convert price text into a number
  const cleanedPrice = priceText.replace(/[^\d.]/g, "");
  const price = Number(cleanedPrice);

  return {
    productName: document.title,
    price: Number.isFinite(price) && price > 0 ? price : null,
    store,
  };
}

// Capture active tab and extract product details
document.addEventListener("DOMContentLoaded", async () => {
  try {
    const tabs = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });

    activeTab = tabs[0];

    if (!activeTab?.url || !/^https?:/.test(activeTab.url)) {
      status.textContent = "Open an Amazon or Flipkart product page first.";
      return;
    }

    productName.value = activeTab.title || "";
    productUrl.value = activeTab.url;

    const results = await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      func: extractProductDetails,
    });

    const details = results[0]?.result;

    if (!details) {
      status.textContent = "Could not read product details.";
      return;
    }

    detectedStore = details.store;

    if (details.price !== null) {
      currentPrice.value = details.price;
      status.style.color = "green";
      status.textContent = `${detectedStore}: Price detected!`;
    } else {
      status.style.color = "red";
      status.textContent =
        "Price not detected. This page may need a new selector.";
    }

    if (detectedStore === "Unknown") {
      status.style.color = "red";
      status.textContent = "Currently, Amazon and Flipkart are supported.";
    }

  } catch (error) {
    console.error("Extraction error:", error);
    status.style.color = "red";
    status.textContent = "Unable to extract price from this page.";
  }
});

// Validate and submit tracking details
trackBtn.addEventListener("click", async () => {
  const name = productName.value.trim();
  const url = productUrl.value.trim();
  const current = Number(currentPrice.value);
  const target = Number(targetPrice.value);
  const email = userEmail.value.trim();

  if (!name || !url || !email || !currentPrice.value || !targetPrice.value) {
    status.style.color = "red";
    status.textContent = "Please fill in all required fields.";
    return;
  }

  if (detectedStore !== "Amazon" && detectedStore !== "Flipkart") {
    status.style.color = "red";
    status.textContent = "Currently, only Amazon and Flipkart are supported.";
    return;
  }

  if (
    !Number.isFinite(current) ||
    !Number.isFinite(target) ||
    current <= 0 ||
    target <= 0
  ) {
    status.style.color = "red";
    status.textContent = "Enter valid prices.";
    return;
  }

  if (target >= current) {
    status.style.color = "red";
    status.textContent = "Target price must be below current price.";
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    status.style.color = "red";
    status.textContent = "Enter a valid email address.";
    return;
  }

  const payload = {
    product_name: name,
    url: url,
    store: detectedStore,
    current_price: current,
    target_price: target,
    user_email: email,
  };

  try {
    trackBtn.disabled = true;
    status.style.color = "blue";
    status.textContent = "Sending product to PricePulse...";

    const response = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const responseText = await response.text();

    if (!response.ok) {
      throw new Error(
        `Webhook request failed (${response.status}): ${responseText}`
      );
    }

    let result;

    try {
      result = JSON.parse(responseText);
    } catch {
      result = responseText;
    }

    console.log("PricePulse response:", result);

    status.style.color = "green";
    status.textContent = "Product successfully submitted to PricePulse!";

  } catch (error) {
    console.error("PricePulse error:", error);

    status.style.color = "red";
    status.textContent =
      "Failed to submit product. Check your connection and try again.";

  } finally {
    trackBtn.disabled = false;
  }
});
