const WEBHOOK_URL =

    "https://shubham-pricepulse.app.n8n.cloud/webhook/pricepulse-track";

 

const elements = {

    singleView: document.getElementById("singleView"),

    wishlistView: document.getElementById("wishlistView"),

    userEmail: document.getElementById("userEmail"),

    productName: document.getElementById("productName"),

    productUrl: document.getElementById("productUrl"),

    currentPrice: document.getElementById("currentPrice"),

    targetPrice: document.getElementById("targetPrice"),

    refreshProductBtn: document.getElementById("refreshProductBtn"),

    trackBtn: document.getElementById("trackBtn"),

    compareBtn: document.getElementById("compareBtn"),

    compareResult: document.getElementById("compareResult"),

    trackWishlistBtn: document.getElementById("trackWishlistBtn"),

    backBtn: document.getElementById("backBtn"),

    wishlistScanBtn: document.getElementById("wishlistScanBtn"),

    wishlistResults: document.getElementById("wishlistResults"),

    wishlistProducts: document.getElementById("wishlistProducts"),

    productCount: document.getElementById("productCount"),

    selectAllBtn: document.getElementById("selectAllBtn"),

    deselectAllBtn: document.getElementById("deselectAllBtn"),

    discountSelect: document.getElementById("discountSelect"),

    customDiscount: document.getElementById("customDiscount"),

    selectedCount: document.getElementById("selectedCount"),

    trackSelectedBtn: document.getElementById("trackSelectedBtn"),

    statusMessage: document.getElementById("statusMessage")

};

 

const missingElements = Object.entries(elements)

    .filter(([, element]) => !element)

    .map(([id]) => id);

 

if (missingElements.length) {

    console.error("PricePulse missing HTML elements:", missingElements);

    throw new Error(

        "Missing popup.html elements: " + missingElements.join(", ")

    );

}

 

let wishlistItems = [];

 

// --------------------------------------------------

// GENERAL HELPERS

// --------------------------------------------------

 

function showStatus(message, type = "success") {

    elements.statusMessage.textContent = message;

    elements.statusMessage.classList.remove(

        "hidden",

        "success",

        "error"

    );

    elements.statusMessage.classList.add(type);

}

 

function hideStatus() {

    elements.statusMessage.classList.add("hidden");

}

 

function setButtonLoading(button, loading, loadingText, originalText) {

    button.disabled = loading;

    button.textContent = loading ? loadingText : originalText;

}

 

function parsePrice(value) {

    if (value === null || value === undefined) return 0;

 

    const cleaned = String(value).replace(/[^\d.,]/g, "");

    if (!cleaned) return 0;

 

    const price = parseFloat(cleaned.replace(/,/g, ""));

    return Number.isFinite(price) ? price : 0;

}

 

function getStoreFromUrl(url) {

    const lowerUrl = String(url).toLowerCase();

 

    if (lowerUrl.includes("amazon.")) return "Amazon";

    if (lowerUrl.includes("flipkart.com")) return "Flipkart";

 

    return "Unknown";

}

 

function getEmail() {

    return elements.userEmail.value.trim();

}

 

function validateEmail() {

    const email = getEmail();

 

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {

        showStatus("Please enter a valid email address.", "error");

        elements.userEmail.focus();

        return false;

    }

 

    return true;

}

 

function switchView(view) {

    hideStatus();

 

    if (view === "wishlist") {

        elements.singleView.classList.add("hidden");

        elements.wishlistView.classList.remove("hidden");

    } else {

        elements.wishlistView.classList.add("hidden");

        elements.singleView.classList.remove("hidden");

    }

}

 

async function getActiveTab() {

    const tabs = await chrome.tabs.query({

        active: true,

        currentWindow: true

    });

 

    if (!tabs.length || !tabs[0].id) {

        throw new Error("Could not find the active browser tab.");

    }

 

    return tabs[0];

}

 

// --------------------------------------------------

// SINGLE PRODUCT EXTRACTION

// --------------------------------------------------

 

function extractRetailerProductDetails() {

    const host = location.hostname.toLowerCase();

    const isAmazon = host.includes("amazon.");

    const isFlipkart = host.includes("flipkart.com");

 

    if (!isAmazon && !isFlipkart) {

        return {

            title: document.title || "",

            price: 0,

            image: "",

            error: "Open an Amazon or Flipkart product page."

        };

    }

 

    const clean = value =>

        String(value || "").replace(/\s+/g, " ").trim();

 

    const parseAmount = value => {

        const text = clean(value).replace(/\u00a0/g, " ");

        const match = text.match(/(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)/i);

 

        if (match) {

            return Number(match[1].replace(/,/g, "")) || 0;

        }

 

        const numeric = text.match(/^([\d,]+(?:\.\d{1,2})?)$/);

 

        return numeric

            ? Number(numeric[1].replace(/,/g, "")) || 0

            : 0;

    };

 

    const visible = node => {

        if (!node) return false;

 

        const style = getComputedStyle(node);

        const rect = node.getBoundingClientRect();

 

        return (

            style.display !== "none" &&

            style.visibility !== "hidden" &&

            rect.width > 0 &&

            rect.height > 0

        );

    };

 

    const isStruck = node => {

        if (!node) return false;

 

        if (node.closest("del,s,strike,.a-text-price,[data-a-strike='true']")) return true;

 

        const decoration =

            getComputedStyle(node).textDecorationLine || "";

 

        return decoration.includes("line-through");

    };

 

    const readNode = node => {

        if (!node) return "";

 

        return clean(

            node.getAttribute("content") ||

            node.getAttribute("value") ||

            node.innerText ||

            node.textContent ||

            ""

        );

    };

 

    const titleSelectors = isAmazon

        ? [

            "#productTitle",

            "h1.product-title-word-break",

            "meta[property='og:title']"

        ]

        : [

            "h1",

            "span.VU-ZEz",

            "meta[property='og:title']"

        ];

 

    let title = "";

 

    for (const selector of titleSelectors) {

        const node = document.querySelector(selector);

        const value = readNode(node);

 

        if (value.length > 5) {

            title = value;

            break;

        }

    }

 

    title = (title || document.title || "")

        .replace(/\s*[|–-]\s*Amazon\.in.*$/i, "")

        .replace(/\s*[|–-]\s*Flipkart\.com.*$/i, "")

        .replace(/\s+/g, " ")

        .trim();

 

    const selectors = isAmazon

        ? [

            // Current Amazon price containers

            "#corePriceDisplay_desktop_feature_div .priceToPay .a-offscreen",

            "#corePriceDisplay_desktop_feature_div .a-price:not(.a-text-price) .a-offscreen",

            "#apex_desktop .priceToPay .a-offscreen",

            "#apex_desktop .a-price:not(.a-text-price) .a-offscreen",

            ".apexPriceToPay .a-offscreen",

            ".priceToPay .a-offscreen",

            // Selectors from the previously working PricePulse version

            ".a-price:not(.a-text-price) .a-offscreen",

            ".a-price .a-offscreen",

            "#priceblock_ourprice",

            "#priceblock_dealprice",

            "#price_inside_buybox",

            // Structured price metadata

            "meta[property='product:price:amount']",

            "meta[property='og:price:amount']",

            "meta[itemprop='price']",

            "[itemprop='price'][content]"

        ]

        : [

            // Selectors from the previously working PricePulse version

            "div.v1zwn21n.v1zwn20",

            ".Nx9bqj.CxhGGd",

            "div._30jeq3._16Jk6d",

            "div.Nx9bqj",

            // Additional current/fallback selectors

            "[class*='Nx9bqj']",

            "[class*='_30jeq3']",

            "[class*='CxhGGd']",

            "[class*='sellingPrice']",

            "[itemprop='price']",

            "meta[property='product:price:amount']",

            "meta[property='og:price:amount']",

            "meta[itemprop='price']",

            "[itemprop='price'][content]"

        ];

 

    let price = 0;

 

    for (const selector of selectors) {

        for (const node of document.querySelectorAll(selector)) {

            if (isStruck(node)) continue;

 

            const amount = parseAmount(readNode(node));

 

            if (amount > 0) {

                price = amount;

                break;

            }

        }

 

        if (price) break;

    }

 

    // JSON-LD fallback

    if (!price) {

        for (const script of document.querySelectorAll(

            "script[type='application/ld+json']"

        )) {

            try {

                const parsed = JSON.parse(script.textContent || "null");

 

                const visit = value => {

                    if (!value || typeof value !== "object" || price) return;

 

                    if (value.price !== undefined) {

                        price =

                            parseAmount(value.price) ||

                            Number(value.price) ||

                            0;

                    }

 

                    if (!price && value.offers) visit(value.offers);

 

                    if (!price && Array.isArray(value)) {

                        value.forEach(visit);

                    } else if (!price) {

                        Object.values(value).forEach(visit);

                    }

                };

 

                visit(parsed);

            } catch (_) {}

 

            if (price > 0) break;

        }

    }

 

    // Flipkart fallback

    if (!price && isFlipkart) {

        const nodes = Array.from(

            document.querySelectorAll("div,span")

        )

            .filter(node => visible(node) && !isStruck(node))

            .map(node => ({

                node,

                text: readNode(node)

            }))

            .filter(item =>

                item.text.length <= 32 &&

                /(?:₹|Rs\.?|INR)\s*[\d,]+/i.test(item.text)

            )

            .sort((a, b) => a.text.length - b.text.length);

 

        for (const item of nodes) {

            const amount = parseAmount(item.text);

 

            if (amount > 100) {

                price = amount;

                break;

            }

        }

    }

 

    let image =

        document.querySelector("meta[property='og:image']")?.content || "";

 

    if (!image && isAmazon) {

        image =

            document.querySelector("#landingImage, #imgBlkFront")?.src || "";

    }

 

    if (!image && isFlipkart) {

        image =

            document.querySelector(

                "img._396cs4, img._2r_T1I, img[src*='rukminim']"

            )?.src || "";

    }

 

    return {

        title,

        price,

        image,

        url: location.href

    };

}

 

async function extractSingleProduct() {

    hideStatus();

 

    try {

        const tab = await getActiveTab();

 

        elements.productName.value = "";

        elements.productUrl.value = tab.url || "";

        elements.currentPrice.value = "";

        elements.targetPrice.value = "";

 

        let data = {};

 

        // Retailer pages often hydrate the price after the popup opens.

        // Retry for up to roughly 9 seconds before reporting unavailable.

        for (let attempt = 0; attempt < 12; attempt++) {

            const [injected] = await chrome.scripting.executeScript({

                target: { tabId: tab.id },

                func: extractRetailerProductDetails

            });

 

            data = injected?.result || {};

 

            if (Number(data.price) > 0) break;

 

            if (attempt < 11) {

                await new Promise(resolve => setTimeout(resolve, 800));

            }

        }

 

        elements.productName.value = data.title || tab.title || "";

        elements.productUrl.value = tab.url || "";

        elements.currentPrice.value =

            data.price > 0 ? data.price : "";

 

        if (data.price > 0) {

            showStatus(

                `Product loaded. Current price: ₹${Number(

                    data.price

                ).toLocaleString("en-IN")}`

            );

        } else {

            showStatus(

                "Product name loaded, but the retailer did not expose a readable price. Try Refresh after the page finishes loading.",

                "error"

            );

        }

    } catch (error) {

        console.error("Single product extraction error:", error);

 

        showStatus(

            "Could not read this page. Open an Amazon or Flipkart product page and try Refresh.",

            "error"

        );

    }

}

 

// --------------------------------------------------

// COMPARE AMAZON AND FLIPKART

// --------------------------------------------------

 

function waitForTabToLoad(tabId, timeout = 30000) {

    return new Promise((resolve, reject) => {

        let finished = false;

 

        const cleanup = () => {

            clearTimeout(timer);

            chrome.tabs.onUpdated.removeListener(listener);

        };

 

        const finish = () => {

            if (finished) return;

 

            finished = true;

            cleanup();

            resolve();

        };

 

        const timer = setTimeout(() => {

            if (finished) return;

 

            finished = true;

            cleanup();

 

            reject(

                new Error("The retailer page took too long to load.")

            );

        }, timeout);

 

        const listener = (updatedTabId, changeInfo) => {

            if (

                updatedTabId === tabId &&

                changeInfo.status === "complete"

            ) {

                finish();

            }

        };

 

        chrome.tabs.onUpdated.addListener(listener);

 

        chrome.tabs.get(tabId, tab => {

            if (chrome.runtime.lastError) return;

 

            if (tab?.status === "complete") finish();

        });

    });

}

 

function showCompareMessage(message, isError = false) {

    elements.compareResult.replaceChildren();

    elements.compareResult.classList.remove("hidden");

 

    const messageElement = document.createElement("p");

 

    messageElement.className = isError

        ? "compare-error"

        : "compare-hint";

 

    messageElement.textContent = message;

 

    elements.compareResult.appendChild(messageElement);

}

 

function getProductStorage(value) {

    const match = String(value || "").match(

        /\b(\d+(?:\.\d+)?)\s*(GB|TB)\b/i

    );

 

    return match

        ? `${match[1]}${match[2].toUpperCase()}`

        : "";

}

 

function getComparisonTitleSimilarity(original, candidate) {

    const stopWords = new Set([

        "with", "for", "the", "and", "new", "online",

        "best", "buy", "price", "offer", "sale", "in",

        "on", "at", "from"

    ]);

 

    const normalize = value =>

        String(value || "")

            .toLowerCase()

            .replace(/(\d+)\s*(gb|tb)\b/gi, "$1$2")

            .replace(/[^a-z0-9]+/g, " ")

            .split(/\s+/)

            .filter(word =>

                word.length > 1 && !stopWords.has(word)

            );

 

    const sourceStorage = getProductStorage(original);

    const candidateStorage = getProductStorage(candidate);

 

    if (

        sourceStorage &&

        candidateStorage &&

        sourceStorage !== candidateStorage

    ) {

        return -1;

    }

 

    const source = new Set(

        normalize(original).filter(

            word => !/^\d+(gb|tb)$/.test(word)

        )

    );

 

    const target = new Set(

        normalize(candidate).filter(

            word => !/^\d+(gb|tb)$/.test(word)

        )

    );

 

    if (!source.size || !target.size) return 0;

 

    let common = 0;

 

    source.forEach(word => {

        if (target.has(word)) common++;

    });

 

    const coverage = common / source.size;

    const precision = common / target.size;

 

    let score = (coverage * 0.7) + (precision * 0.3);

 

    if (sourceStorage && candidateStorage === sourceStorage) {

        score += 0.12;

    }

 

    const accessoryWords =

        /\b(case|cover|charger|cable|screen protector|tempered glass|skin|back cover)\b/i;

 

    if (

        accessoryWords.test(candidate) &&

        !accessoryWords.test(original)

    ) {

        return -1;

    }

 

    return Math.min(score, 1);

}

 

// Search results do not need a price.

// The actual price is extracted from the product detail page.

function extractRetailerSearchResult() {

    const host = location.hostname.toLowerCase();

    const isAmazon = host.includes("amazon.");

    const isFlipkart = host.includes("flipkart.com");

 

    const clean = value =>

        String(value || "").replace(/\s+/g, " ").trim();

 

    const canonical = value => {

        try {

            const url = new URL(value, location.origin);

            url.hash = "";

 

            if (isAmazon) {

                const match = url.pathname.match(

                    /\/dp\/([A-Z0-9]{10})/i

                );

 

                if (match) {

                    return `https://www.amazon.in/dp/${match[1]}`;

                }

            }

 

            return url.href;

        } catch (_) {

            return "";

        }

    };

 

    const results = [];

    const seen = new Set();

 

    if (isAmazon) {

        document.querySelectorAll(

            'div[data-component-type="s-search-result"]'

        ).forEach(card => {

            const link = card.querySelector(

                "h2 a, a.a-link-normal.s-no-outline"

            );

 

            const titleNode = card.querySelector(

                "h2 a span, h2 span"

            );

 

            const imageNode = card.querySelector("img.s-image");

 

            const title = clean(

                titleNode?.innerText ||

                titleNode?.textContent ||

                link?.getAttribute("aria-label")

            );

 

            const url = canonical(link?.href || "");

 

            const image =

                imageNode?.currentSrc ||

                imageNode?.src ||

                "";

 

            if (title && url && !seen.has(url)) {

                seen.add(url);

 

                results.push({

                    product_name: title,

                    url,

                    image

                });

            }

        });

 

        return results;

    }

 

    if (isFlipkart) {

        document.querySelectorAll('a[href*="/p/"]').forEach(link => {

            const url = canonical(link.href);

 

            if (!url || seen.has(url)) return;

 

            let container = link;

            let best = null;

 

            for (

                let level = 0;

                level < 7 && container;

                level++, container = container.parentElement

            ) {

                const imageNode = container.querySelector("img");

 

                const text = clean(

                    container.innerText || container.textContent

                );

 

                if (

                    imageNode &&

                    text.length > 8 &&

                    text.length < 1400

                ) {

                    const titleNode = container.querySelector(

                        ".KzDlHZ, .wjcEIp, .IRpwTa, [class*='title']"

                    );

 

                    const title = clean(

                        link.getAttribute("title") ||

                        link.getAttribute("aria-label") ||

                        titleNode?.innerText ||

                        titleNode?.textContent ||

                        imageNode.alt ||

                        link.innerText ||

                        link.textContent

                    );

 

                    if (title.length > 5) {

                        best = {

                            product_name: title,

                            url,

                            image:

                                imageNode.currentSrc ||

                                imageNode.src ||

                                ""

                        };

 

                        break;

                    }

                }

            }

 

            if (best) {

                seen.add(url);

                results.push(best);

            }

        });

    }

 

    return results;

}

 

function renderComparisonProduct(

    currentProduct,

    otherProduct,

    currentStore,

    otherStore

) {

    elements.compareResult.replaceChildren();

    elements.compareResult.classList.remove("hidden");

 

    const heading = document.createElement("div");

    heading.className = "compare-heading";

    heading.textContent = "Same product — price comparison";

 

    const name = document.createElement("div");

    name.className = "compare-product-name";

    name.textContent =

        otherProduct.title || currentProduct.title;

 

    const card = document.createElement("button");

    card.type = "button";

    card.className = "compare-product";

    card.setAttribute(

        "aria-label",

        `Open matching product on ${otherStore}`

    );

 

    const image = document.createElement("img");

    image.src =

        otherProduct.image || currentProduct.image || "";

    image.alt =

        otherProduct.title || currentProduct.title;

    image.referrerPolicy = "no-referrer";

 

    const info = document.createElement("div");

    info.className = "compare-product-info";

 

    const source = document.createElement("span");

    source.className = "compare-source";

    source.textContent = `${otherStore} matching listing`;

 

    info.append(name, source);

    card.append(image, info);

 

    card.addEventListener("click", () => {

        chrome.tabs.create({

            url: otherProduct.url,

            active: true

        });

    });

 

    const prices = document.createElement("div");

    prices.className = "compare-price-grid";

 

    const makePrice = (store, value) => {

        const cell = document.createElement("div");

        cell.className = "compare-price-cell";

 

        const label = document.createElement("div");

        label.className = "compare-retailer-label";

        label.textContent = store;

 

        const amount = document.createElement("div");

        amount.className = "compare-price-value";

 

        amount.textContent =

            value > 0

                ? `₹${Number(value).toLocaleString("en-IN")}`

                : "Price unavailable";

 

        cell.append(label, amount);

 

        return cell;

    };

 

    prices.append(

        makePrice(currentStore, currentProduct.price),

        makePrice(otherStore, otherProduct.price)

    );

 

    const hint = document.createElement("p");

    hint.className = "compare-hint";

    hint.textContent =

        `Click the matching ${otherStore} listing to open its product page. Prices are displayed independently and are never used to decide the match.`;

 

    elements.compareResult.append(

        heading,

        card,

        prices,

        hint

    );

}

 

async function compareOtherStore() {

    let temporaryTabId = null;

 

    try {

        hideStatus();

 

        elements.compareBtn.disabled = true;

        elements.compareBtn.textContent = "Comparing prices...";

 

        showCompareMessage(

            "Reading the current product and searching the other retailer..."

        );

 

        const activeTab = await getActiveTab();

 

        if (!activeTab.url || !activeTab.id) {

            throw new Error(

                "Could not detect the current product page."

            );

        }

 

        const host = new URL(activeTab.url).hostname.toLowerCase();

 

        const currentStore = host.includes("amazon.")

            ? "Amazon"

            : host.includes("flipkart.com")

                ? "Flipkart"

                : "";

 

        if (!currentStore) {

            throw new Error(

                "Open an Amazon or Flipkart product page first."

            );

        }

 

        const otherStore =

            currentStore === "Amazon"

                ? "Flipkart"

                : "Amazon";

 

        const [currentResult] =

            await chrome.scripting.executeScript({

                target: { tabId: activeTab.id },

                func: extractRetailerProductDetails

            });

 

        const currentProduct =

            currentResult?.result || {};

 

        if (!currentProduct.title) {

            throw new Error(

                "Could not identify the product on the current page."

            );

        }

 

        const query = currentProduct.title;

 

        const searchUrl =

            otherStore === "Amazon"

                ? `https://www.amazon.in/s?k=${encodeURIComponent(query)}`

                : `https://www.flipkart.com/search?q=${encodeURIComponent(query)}`;

 

        const searchTab = await chrome.tabs.create({

            url: searchUrl,

            active: false

        });

 

        temporaryTabId = searchTab.id;

 

        await waitForTabToLoad(temporaryTabId);

 

        await new Promise(resolve =>

            setTimeout(resolve, 1800)

        );

 

        const [searchResult] =

            await chrome.scripting.executeScript({

                target: { tabId: temporaryTabId },

                func: extractRetailerSearchResult

            });

 

        const candidates = (searchResult?.result || [])

            .map(item => ({

                ...item,

                score: getComparisonTitleSimilarity(

                    query,

                    item.product_name

                )

            }))

            .filter(item => item.score >= 0.48)

            .sort((a, b) => b.score - a.score);

 

        if (!candidates.length) {

            throw new Error(

                `No likely matching ${otherStore} listing was found. The retailer may have blocked or changed its search page.`

            );

        }

 

        let verifiedProduct = null;

 

        for (const candidate of candidates.slice(0, 5)) {

            await chrome.tabs.update(temporaryTabId, {

                url: candidate.url,

                active: false

            });

 

            await waitForTabToLoad(temporaryTabId);

 

            await new Promise(resolve =>

                setTimeout(resolve, 1000)

            );

 

            const [detailResult] =

                await chrome.scripting.executeScript({

                    target: { tabId: temporaryTabId },

                    func: extractRetailerProductDetails

                });

 

            const detail = detailResult?.result || {};

 

            const detailTitle =

                detail.title || candidate.product_name;

 

            const detailScore =

                getComparisonTitleSimilarity(

                    query,

                    detailTitle

                );

 

            if (detailScore >= 0.48) {

                verifiedProduct = {

                    title: detailTitle,

                    url: candidate.url,

                    image: detail.image || candidate.image,

                    price: Number(detail.price) || 0

                };

 

                break;

            }

        }

 

        if (!verifiedProduct) {

            throw new Error(

                `Could not verify a matching ${otherStore} product page.`

            );

        }

 

        renderComparisonProduct(

            {

                title: currentProduct.title,

                price: Number(currentProduct.price) || 0,

                image: currentProduct.image

            },

            verifiedProduct,

            currentStore,

            otherStore

        );

 

    } catch (error) {

        console.error(

            "PricePulse comparison error:",

            error

        );

 

        showCompareMessage(

            error.message || "Could not compare this product.",

            true

        );

 

    } finally {

        if (temporaryTabId !== null) {

            chrome.tabs.remove(

                temporaryTabId,

                () => {

                    void chrome.runtime.lastError;

                }

            );

        }

 

        elements.compareBtn.disabled = false;

        elements.compareBtn.innerHTML =

            "<span>⇄</span> Compare Others";

    }

}

 

// --------------------------------------------------

// SEND PRODUCT TO N8N

// --------------------------------------------------

 

async function sendProductToWebhook(product) {

    const payload = {

        product_name: product.product_name,

        url: product.url,

        store: product.store,

        current_price: Number(product.current_price),

        target_price: Number(product.target_price),

        user_email: getEmail()

    };

 

    const response = await fetch(WEBHOOK_URL, {

        method: "POST",

        headers: {

            "Content-Type": "application/json"

        },

        body: JSON.stringify(payload)

    });

 

    if (!response.ok) {

        throw new Error(

            `Webhook request failed with status ${response.status}`

        );

    }

 

    return response;

}

 

// --------------------------------------------------

// SINGLE PRODUCT TRACKING

// --------------------------------------------------

 

async function trackSingleProduct() {

    hideStatus();

 

    if (!validateEmail()) return;

 

    const product = {

        product_name: elements.productName.value.trim(),

        url: elements.productUrl.value.trim(),

        store: getStoreFromUrl(elements.productUrl.value),

        current_price: parsePrice(elements.currentPrice.value),

        target_price: parsePrice(elements.targetPrice.value)

    };

 

    if (!product.product_name || !product.url) {

        showStatus(

            "Product name and URL are required.",

            "error"

        );

        return;

    }

 

    if (

        !product.current_price ||

        !product.target_price

    ) {

        showStatus(

            "Please enter both current price and target price.",

            "error"

        );

        return;

    }

 

    if (product.target_price >= product.current_price) {

        showStatus(

            "Target price must be lower than current price.",

            "error"

        );

        return;

    }

 

    try {

        setButtonLoading(

            elements.trackBtn,

            true,

            "Submitting...",

            "Track Product"

        );

 

        await sendProductToWebhook(product);

 

        showStatus(

            "Product successfully added to your watchlist."

        );

 

    } catch (error) {

        console.error("Single tracking error:", error);

 

        showStatus(

            "Could not submit product. Please try again.",

            "error"

        );

 

    } finally {

        setButtonLoading(

            elements.trackBtn,

            false,

            "Submitting...",

            "Track Product"

        );

    }

}

 

// --------------------------------------------------

// WISHLIST PRODUCT EXTRACTION

// --------------------------------------------------

 

async function extractWishlistProducts() {

    const tab = await getActiveTab();

 

    const results = await chrome.scripting.executeScript({

        target: { tabId: tab.id },

 

        func: () => {

            const currentUrl = location.href.toLowerCase();

 

            const isAmazon =

                currentUrl.includes("amazon.");

 

            const isFlipkart =

                currentUrl.includes("flipkart.com");

 

            if (!isAmazon && !isFlipkart) {

                throw new Error(

                    "Please open your Amazon or Flipkart wishlist first."

                );

            }

 

            const normalize = value =>

                String(value || "")

                    .replace(/\s+/g, " ")

                    .trim();

 

            const getText = (parent, selectors) => {

                for (const selector of selectors) {

                    const element =

                        parent.querySelector(selector);

 

                    if (!element) continue;

 

                    const value =

                        element.getAttribute("content") ||

                        element.getAttribute("title") ||

                        element.innerText ||

                        element.textContent ||

                        "";

 

                    if (normalize(value)) {

                        return normalize(value);

                    }

                }

 

                return "";

            };

 

            const titleSelectors = isAmazon

                ? [

                    "h2 a span",

                    ".a-link-normal h2",

                    ".a-truncate-full",

                    "[data-item-name]",

                    "h2"

                ]

                : [

                    ".KzDlHZ",

                    ".wjcEIp",

                    "._4rR01T",

                    "a[title]",

                    "h2"

                ];

 

            const priceSelectors = isAmazon

                ? [

                    ".a-price .a-offscreen",

                    ".a-price-whole",

                    "[data-a-color='price'] .a-offscreen"

                ]

                : [

                    ".Nx9bqj",

                    "._30jeq3",

                    ".yRaY8j",

                    "[class*='price']"

                ];

 

            const productLinks = Array.from(

                document.querySelectorAll("a[href]")

            ).filter(link => {

                const href = link.href.toLowerCase();

 

                if (isAmazon) {

                    return (

                        href.includes("/dp/") ||

                        href.includes("/gp/product/")

                    );

                }

 

                return href.includes("/p/");

            });

 

            const products = [];

            const seenProductKeys = new Set();

 

            // Multiple wishlist anchors can point to the same product with

            // different tracking parameters. Deduplicate by retailer ID.

            const getProductIdentity = rawUrl => {

                try {

                    const parsed = new URL(rawUrl, location.origin);

                    parsed.hash = "";

 

                    if (isAmazon) {

                        const match = parsed.pathname.match(

                            /\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i

                        );

 

                        if (match) {

                            const asin = match[1].toUpperCase();

                            return {

                                key: `amazon:${asin}`,

                                url: `${parsed.origin}/dp/${asin}`

                            };

                        }

                    }

 

                    if (isFlipkart) {

                        const pid = parsed.searchParams.get("pid");

                        const pathMatch = parsed.pathname.match(/\/p\/([^/?#]+)/i);

                        const identity = pid || pathMatch?.[1] || parsed.pathname;

                        const cleanUrl = `${parsed.origin}${parsed.pathname}` +

                            (pid ? `?pid=${encodeURIComponent(pid)}` : "");

 

                        return {

                            key: `flipkart:${String(identity).toLowerCase()}`,

                            url: cleanUrl

                        };

                    }

 

                    parsed.search = "";

                    return { key: parsed.href, url: parsed.href };

                } catch (_) {

                    return { key: String(rawUrl), url: String(rawUrl) };

                }

            };

 

            productLinks.forEach(link => {

                let container = link;

                let bestProduct = null;

 

                for (

                    let level = 0;

                    level < 9 && container;

                    level++

                ) {

                    const name =

                        getText(container, titleSelectors) ||

                        normalize(

                            link.getAttribute("title") ||

                            link.getAttribute("aria-label")

                        );

 

                    const priceText = getText(

                        container,

                        priceSelectors

                    );

 

                    const cleanedPrice = priceText.replace(

                        /[^\d.,]/g,

                        ""

                    );

 

                    const price = parseFloat(

                        cleanedPrice.replace(/,/g, "")

                    );

 

                    if (

                        name.length > 3 &&

                        Number.isFinite(price) &&

                        price > 0

                    ) {

                        bestProduct = {

                            product_name: name,

                            url: link.href,

                            current_price: price,

                            store: isAmazon

                                ? "Amazon"

                                : "Flipkart"

                        };

 

                        break;

                    }

 

                    container = container.parentElement;

                }

 

                if (!bestProduct) return;

 

                bestProduct.product_name =

                    bestProduct.product_name

                        .replace(

                            /\s*[|–-]\s*Amazon\.in.*$/i,

                            ""

                        )

                        .replace(

                            /\s*[|–-]\s*Flipkart\.com.*$/i,

                            ""

                        )

                        .trim();

 

                if (!bestProduct.product_name) return;

 

                const identity = getProductIdentity(bestProduct.url);

 

                if (seenProductKeys.has(identity.key)) return;

 

                seenProductKeys.add(identity.key);

                bestProduct.url = identity.url;

                products.push(bestProduct);

            });

 

            return products;

        }

    });

 

    return results?.[0]?.result || [];

}

 

// --------------------------------------------------

// WISHLIST VIEW

// --------------------------------------------------

 

function showWishlistView() {

    switchView("wishlist");

}

 

function showSingleView() {

    switchView("single");

}

 

async function scanWishlist() {

    hideStatus();

 

    try {

        setButtonLoading(

            elements.wishlistScanBtn,

            true,

            "Scanning wishlist...",

            "Scan Wishlist"

        );

 

        const products = await extractWishlistProducts();

 

        if (!products.length) {

            elements.wishlistResults.classList.add("hidden");

 

            showStatus(

                "No wishlist products with readable prices were found. Make sure your wishlist is open, logged in and fully loaded.",

                "error"

            );

 

            return;

        }

 

        const discount = getDiscount();

 

        wishlistItems = products.map((product, index) => ({

            ...product,

            id: `${Date.now()}-${index}`,

            selected: true,

            targetPrice: calculateTargetPrice(

                product.current_price,

                discount

            ),

            targetOverridden: false

        }));

 

        renderWishlist();

 

        elements.wishlistResults.classList.remove("hidden");

 

        showStatus(

            `${wishlistItems.length} wishlist product(s) found.`

        );

 

    } catch (error) {

        console.error(

            "Wishlist extraction error:",

            error

        );

 

        showStatus(

            error.message ||

            "Could not scan wishlist. Please check the active tab.",

            "error"

        );

 

    } finally {

        setButtonLoading(

            elements.wishlistScanBtn,

            false,

            "Scanning wishlist...",

            "Scan Wishlist"

        );

    }

}

 

// --------------------------------------------------

// DISCOUNT AND TARGET PRICE

// --------------------------------------------------

 

function getDiscount() {

    let discount;

 

    if (elements.discountSelect.value === "custom") {

        discount = Number(elements.customDiscount.value);

    } else {

        discount = Number(elements.discountSelect.value);

    }

 

    if (

        !Number.isFinite(discount) ||

        discount < 0 ||

        discount > 90

    ) {

        throw new Error(

            "Enter a discount between 0% and 90%."

        );

    }

 

    return discount;

}

 

function calculateTargetPrice(currentPrice, discount) {

    return Number(

        (currentPrice * (1 - discount / 100)).toFixed(2)

    );

}

 

function getProductTarget(product) {

    if (product.targetOverridden) {

        return Number(product.targetPrice);

    }

 

    return calculateTargetPrice(

        product.current_price,

        getDiscount()

    );

}

 

function updateDiscountTargets() {

    try {

        const discount = getDiscount();

 

        wishlistItems.forEach(product => {

            if (!product.targetOverridden) {

                product.targetPrice = calculateTargetPrice(

                    product.current_price,

                    discount

                );

            }

        });

 

        renderWishlist();

        hideStatus();

 

    } catch (error) {

        showStatus(error.message, "error");

    }

}

 

// --------------------------------------------------

// RENDER WISHLIST

// --------------------------------------------------

 

function renderWishlist() {

    elements.wishlistProducts.innerHTML = "";

 

    elements.productCount.textContent =

        `${wishlistItems.length} product(s) found`;

 

    wishlistItems.forEach(product => {

        const card = document.createElement("div");

        card.className = "cart-product";

 

        const header = document.createElement("div");

        header.className = "cart-product-header";

 

        const checkbox = document.createElement("input");

        checkbox.type = "checkbox";

        checkbox.checked = product.selected;

 

        checkbox.addEventListener("change", () => {

            product.selected = checkbox.checked;

            updateSelectedCount();

        });

 

        const name = document.createElement("strong");

        name.className = "cart-product-name";

        name.textContent = product.product_name;

 

        header.appendChild(checkbox);

        header.appendChild(name);

 

        const store = document.createElement("p");

        store.className = "cart-product-store";

        store.textContent = product.store;

 

        const current = document.createElement("p");

        current.className = "cart-product-price";

        current.textContent =

            `Current Price: ₹${product.current_price.toFixed(2)}`;

 

        const targetLabel = document.createElement("label");

        targetLabel.textContent = "Target Price (₹)";

 

        const targetInput = document.createElement("input");

        targetInput.type = "number";

        targetInput.min = "0.01";

        targetInput.step = "0.01";

        targetInput.className = "target-input";

        targetInput.value =

            getProductTarget(product).toFixed(2);

 

        targetInput.addEventListener("change", () => {

            const newTarget = Number(targetInput.value);

 

            if (

                !Number.isFinite(newTarget) ||

                newTarget <= 0 ||

                newTarget >= product.current_price

            ) {

                showStatus(

                    `Target price for "${product.product_name}" must be below its current price.`,

                    "error"

                );

 

                targetInput.value =

                    getProductTarget(product).toFixed(2);

 

                return;

            }

 

            product.targetPrice = newTarget;

            product.targetOverridden = true;

 

            showStatus(

                `Custom target saved for "${product.product_name}".`

            );

 

            const hint = card.querySelector(".target-hint");

 

            if (hint) {

                hint.textContent = "Custom target price";

            }

        });

 

        const hint = document.createElement("p");

        hint.className = "target-hint";

        hint.textContent = product.targetOverridden

            ? "Custom target price"

            : `${getDiscount()}% discount target`;

 

        card.appendChild(header);

        card.appendChild(store);

        card.appendChild(current);

        card.appendChild(targetLabel);

        card.appendChild(targetInput);

        card.appendChild(hint);

 

        elements.wishlistProducts.appendChild(card);

    });

 

    updateSelectedCount();

}

 

function updateSelectedCount() {

    const count = wishlistItems.filter(

        product => product.selected

    ).length;

 

    elements.selectedCount.textContent = count;

}

 

// --------------------------------------------------

// SELECT / DESELECT

// --------------------------------------------------

 

function selectAllProducts() {

    wishlistItems.forEach(product => {

        product.selected = true;

    });

 

    renderWishlist();

}

 

function deselectAllProducts() {

    wishlistItems.forEach(product => {

        product.selected = false;

    });

 

    renderWishlist();

}

 

// --------------------------------------------------

// TRACK SELECTED WISHLIST PRODUCTS

// --------------------------------------------------

 

async function trackSelectedProducts() {

    hideStatus();

 

    if (!validateEmail()) return;

 

    const selectedProducts = wishlistItems.filter(

        product => product.selected

    );

 

    if (!selectedProducts.length) {

        showStatus(

            "Please select at least one product.",

            "error"

        );

        return;

    }

 

    try {

        getDiscount();

    } catch (error) {

        showStatus(error.message, "error");

        return;

    }

 

    const productsToSubmit = [];

 

    for (const product of selectedProducts) {

        const target = getProductTarget(product);

 

        if (

            !Number.isFinite(target) ||

            target <= 0 ||

            target >= product.current_price

        ) {

            showStatus(

                `Please check the target price for "${product.product_name}".`,

                "error"

            );

            return;

        }

 

        productsToSubmit.push({

            product_name: product.product_name,

            url: product.url,

            store: product.store,

            current_price: product.current_price,

            target_price: target

        });

    }

 

    try {

        setButtonLoading(

            elements.trackSelectedBtn,

            true,

            "Submitting products...",

            "Track Selected Products"

        );

 

        let successCount = 0;

        const failedProducts = [];

 

        for (const product of productsToSubmit) {

            try {

                await sendProductToWebhook(product);

                successCount++;

 

            } catch (error) {

                console.error(

                    `Failed to submit ${product.product_name}:`,

                    error

                );

 

                failedProducts.push(product.product_name);

            }

        }

 

        if (failedProducts.length === 0) {

            showStatus(

                `Successfully submitted all ${successCount} selected product(s).`

            );

        } else {

            showStatus(

                `${successCount} submitted. ${failedProducts.length} failed: ${failedProducts.join(", ")}`,

                "error"

            );

        }

 

    } catch (error) {

        console.error(

            "Wishlist submission error:",

            error

        );

 

        showStatus(

            "Could not submit selected products.",

            "error"

        );

 

    } finally {

        setButtonLoading(

            elements.trackSelectedBtn,

            false,

            "Submitting products...",

            "Track Selected Products"

        );

    }

}

 

// --------------------------------------------------

// EVENT LISTENERS

// --------------------------------------------------

 

elements.refreshProductBtn.addEventListener(

    "click",

    extractSingleProduct

);

 

elements.trackBtn.addEventListener(

    "click",

    trackSingleProduct

);

 

elements.compareBtn.addEventListener(

    "click",

    compareOtherStore

);

 

elements.trackWishlistBtn.addEventListener(

    "click",

    showWishlistView

);

 

elements.backBtn.addEventListener(

    "click",

    showSingleView

);

 

elements.wishlistScanBtn.addEventListener(

    "click",

    scanWishlist

);

 

elements.selectAllBtn.addEventListener(

    "click",

    selectAllProducts

);

 

elements.deselectAllBtn.addEventListener(

    "click",

    deselectAllProducts

);

 

elements.discountSelect.addEventListener("change", () => {

    const isCustom =

        elements.discountSelect.value === "custom";

 

    elements.customDiscount.classList.toggle(

        "hidden",

        !isCustom

    );

 

    if (isCustom) {

        elements.customDiscount.focus();

    }

 

    updateDiscountTargets();

});

 

elements.customDiscount.addEventListener(

    "input",

    updateDiscountTargets

);

 

elements.trackSelectedBtn.addEventListener(

    "click",

    trackSelectedProducts

);

 

// --------------------------------------------------

// INITIALIZE

// --------------------------------------------------

 

extractSingleProduct();