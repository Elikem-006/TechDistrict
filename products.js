// TechDistrict product catalogue.
// To put a product on sale, add a salePrice (lower than `price`).

let PRODUCTS = [
    {
        id: 1,
        name: "ASUS TUF GAMING A17",
        category: "Laptops",
        price: 10000,
        salePrice: 9000,
        image: "Asus-front.jpeg",
        images: ["Asus-front.jpeg", "Asus-side.jpeg"],
        hue: 210,
        featured: true,
        description: "AMD Ryzen 7, 16GB RAM, 512GB SSD. A great laptop for work, school and everyday productivity.",
        specs: {
            "Processor": "AMD Ryzen 7 4800H (8-core / 16-thread), base 2.19GHz, max turbo 4.2GHz, 8MB L3 cache",
            "Display": "17.3-inch FHD IPS, 144Hz refresh rate",
            "Memory": "16GB DDR4",
            "Storage": "512GB SSD",
            "Graphics": "4GB RTX 3050 Ti",
            "Keyboard": "Backlit chiclet RGB, numpad",
            "Audio & Speakers": "DTS:X Ultra, array microphone",
            "Wireless": "Wi-Fi 5 2x2 + Bluetooth 5.0",
            "Battery": "48Wh Li-Ion (90Wh optional)",
            "Charger": "Yes",
            "Extras": "720p webcam, Kensington lock slot, RGB backlight, upgradeable RAM & storage, Windows 11, military-grade durability",
            "Condition": "100% Clean"
        }

    },
    {
        id: 2,
        name: "Dell Latitude 7420",
        category: "Laptops",
        price: 5800,
        image: "Dell-7420.jpeg",
        hue: 210,
        featured: true,
        description: "Intel® Core™ i5, 16GB RAM, 512GB SSD. Lightweight premium laptop designed for professionals on the move.",
        specs: {
            "Processor": "Intel® Core™ i5",
            "Generation": "11th Gen",
            "Display": "14-inch",
            "Memory": "16GB DDR4",
            "Storage": "512GB SSD",
            "Keyboard": "Keyboard backlight",
            "Ports": "Type-C_HDMI_USB",
            "Wireless": "Wi-Fi 6e card",
            "Battery": "63Wh, 4-cell",
            "Charger": "Yes",
            "Condition": "100% Clean"
        }
    },
    {
        id: 3,
        name: "HP OMEN 16",
        category: "Laptops",
        price: 10000,
        salePrice: 9600,
        image: "hp-omen-16-1.jpeg",
        hue: 220,
        featured: true,
        description: "Intel® Core™ i5 13th Gen, 16GB DDR5 RAM, 512GB SSD. Suitable for gaming, programming and graphics design.",
        specs: {
            "Processor": "Intel® Core™ i5",
            "Generation": "13th Gen",
            "Display": "16-inch FHD 144Hz",
            "Memory": "16GB DDR5",
            "Storage": "512GB SSD",
            "Graphics": "6GB RTX 3050",
            "Keyboard": "Keyboard backlight",
            "Ports": "Type-C with Thunderbolt 4",
            "Wireless": "Wi-Fi 6e + Bluetooth",
            "Battery": "70Wh, 4-cell",
            "Charger": "Yes",
            "Condition": "98% Clean",
            "Extras": "170° flip, Windows 11"
        }
    },
    {
        id: 4,
        name: "Acer Travel Mate P414RN-51",
        category: "Laptops",
        price: 6500,
        salePrice: 6100,
        image: "Acer-travelmate.jpeg",
        hue: 230,
        featured: true,
        description: "Intel® Core™ i7 11th Gen, 16GB RAM, 512GB SSD. Built for demanding workloads and creative professionals.",
        specs: {
            "Processor": "Intel® Core™ i7 | Base 2.80 GHz",
            "Generation": "11th Gen",
            "Display": "14-inch",
            "Memory": "16GB DDR4",
            "Storage": "512GB SSD",
            "Graphics": "G7 processor",
            "Keyboard": "Acer FineTip keyboard, white backlight",
            "Wireless": "Wi-Fi 6e + Bluetooth",
            "Battery": "56Wh Li-ion",
            "Charger": "Yes",
            "Condition": "100% Clean",
            "Extras": "HD webcam, Windows 11, Stylus pen, Touchscreen"
        }
    },
    {
        id: 5,
        name: "Dell Inspiron 15",
        category: "Laptops",
        price: 5000,
        image: "dell-inspiron-15.jpeg",
        hue: 15,
        featured: true,
        description: "Intel® Core™ i7 11th Gen, 12GB DDR4, 512GB SSD. Suitable for gaming and performance-intensive tasks.",
        specs: {
            "Processor": "Intel® Core™ i7 | Base 2.80 GHz ~ 4.70 GHz ",
            "Generation": "11th Gen",
            "Display": "15.6-inch FHD",
            "Memory": "12GB DDR4",
            "Storage": "512GB SSD",
            "Graphics": "Intel® Iris(R)",
            "Keyboard": "Full-size keyboard with numpad, backlit",
            "Ports": "USB_C with Thunderbolt 4",
            "Wireless": "Wi-Fi 6e + Bluetooth",
            "Battery": "54Wh, 4-cell",
            "Charger": "Yes",
            "Condition": "100% Clean",
            "Extras": "Windows 11"
        }
    },
    {
        id: 6,
        name: "Acer Travelmate P614-52",
        category: "Laptops",
        price: 5600,
        image: "fast-Acer.jpeg",
        hue: 190,
        featured: false,
        description: "Intel® Core™ i7 11th Gen, 16GB ram, 512GB SSD. Ideal for studying, presentations and everyday use.",
        specs: {
            "Processor": "Intel® Core™ i7 | Base 2.80 GHz",
            "Generation": "11th Gen",
            "Display": "14-inch",
            "Memory": "16GB DDR4",
            "Storage": "512GB SSD",
            "Keyboard": "Keyboard light",
            "Wireless": "Wi-Fi 6e + Bluetooth",
            "Battery": "56Wh Li-ion, fast charging",
            "Charger": "Yes",
            "Condition": "100% Clean",
            "Extras": "Windows 11, HD webcam, Fingerprint Sensor"
        }
    },
    {
        id: 7,
        name: "HP Elitebook 830 G8 x360 convertible",
        category: "Laptops",
        price: 7000,
        image: "elitebook-830-g8.jpeg",
        hue: 190,
        featured: false,
        description: "Intel® Core™ i7 11th Gen, 16GB ram, 512GB SSD with x360 convertibility. Ideal for studying, presentations and everyday use.",
        specs: {
            "Processor": "Intel® Core™ i7 | Base 2.80 GHz",
            "Generation": "11th Gen",
            "Display": "13-inch",
            "Memory": "16GB DDR4",
            "Storage": "512GB SSD",
            "Keyboard": "Keyboard light",
            "Wireless": "Wi-Fi 6e + Bluetooth",
            "Battery": "53Wh, 3-cell",
            "Charger": "Yes",
            "Audio & Speakers": "BANG & OLUFSEN",
            "Condition": "100% Clean",
            "Extras": "Windows 11, HD webcam, Fingerprint Sensor, Touchscreen"
        }
    },
    {
        id: 8,
        name: "Dell Latitude 7410",
        category: "Laptops",
        price: 5000,
        image: "dell-7410.jpeg",
        hue: 210,
        featured: false,
        description: "Intel® Core™ i7, 16GB RAM, 512GB SSD. Lightweight premium laptop designed for professionals on the move.",
        specs: {
            "Processor": "Intel® Core™ i7",
            "Generation": "10th Gen",
            "Display": "14-inch",
            "Memory": "16GB DDR4",
            "Storage": "512GB SSD",
            "Keyboard": "Keyboard backlight",
            "Ports": "Type-C_HDMI_USB",
            "Wireless": "Wi-Fi 6e card",
            "Battery": "52Wh, 4-cell",
            "Charger": "Yes",
            "Condition": "100% Clean",
            "Extras": "Windows 11, Face ID, Fingerprint Sensor"
        }
    },
    {
        id: 9,
        name: "Omen by HP Laptop 15-ce0xx",
        category: "Laptops",
        price: 7000,
        image: "omen-laptop-15.jpeg",
        hue: 210,
        featured: false,
        description: "Intel® Core™ i7, 16GB RAM, 512GB SSD, 1TB HDD. Lightweight premium laptop designed for professionals on the move.",
        specs: {
            "Processor": "Intel® Core™ i7-7700HQ | Base 2.80 GHz",
            "Generation": "7th Gen",
            "Display": "15.6-inch",
            "Memory": "16GB DDR4",
            "Storage": "512GB SSD + 1TB HDD",
            "Graphics": "4GB Nvidia Geforce GTX 1050 Ti",
            "Keyboard": "Keyboard backlight",
            "Battery": "70Wh, 4-cell",
            "Charger": "Yes",
            "Condition": "100% Clean",
        }
    },
    {
        id: 10,
        name: "Lenovo Thinkbook 13s",
        category: "Laptops",
        price: 7000,
        image: "thinkbook-13s-face.jpeg",
        images: ["thinkbook-13s-face.jpeg", "thinkbook-13s.jpeg", "thinkbook-13s-ports.jpeg"],
        hue: 210,
        featured: false,
        description: "Intel® Core™ i7, 16GB RAM, 512GB SSD. A beautifully crafted slim laptop with a stunning touchscreen display, powerful 11th Gen Core i7 processor and impressive battery life.",
        specs: {
            "Processor": "Intel® Core™ i7 | Base 2.80 GHz",
            "Generation": "11th Gen",
            "Display": "13-inch",
            "Memory": "16GB DDR4",
            "Storage": "512GB SSD",
            "Graphics": "Intel® Graphics",
            "Keyboard": "Keyboard backlight",
            "Wireless": "Wi-Fi 6e card",
            "Ports": "Type-C_HDMI_USB",
            "Battery": "56Wh",
            "Charger": "Yes",
            "Condition": "100% Clean",
            "Extras": "Windows 11, Touchscreen, Fingerprint Sensor"
        }
    },
    {
        id: 11,
        name: "Microsoft Surface Laptop 3",
        category: "Laptops",
        price: 4700,
        image: "surface-laptop-3.jpeg",
        images: ["surface-laptop-3.jpeg", "surface-laptop-3-face.jpeg", "surface-laptop-3-ports.jpeg"],
        hue: 210,
        featured: true,
        description: "Intel® Core™ i7, 16GB RAM, 256GB SSD.",
        specs: {
            "Processor": "Intel® Core™ i7 | Base 2.30Ghz ~ Max Turbo 4.90Ghz | L3 Cache: 8mb | 8 Processors",
            "Generation": "10th Gen",
            "Display": "14-inch 2k + Touch",
            "Memory": "16GB DDR4",
            "Storage": "256GB PCIe NVMe SSD",
            "Graphics": "Intel® Iris Graphics",
            "Keyboard": "QWERTY + Keyboard backlight",
            "Wireless": "Wi-Fi 6e (802.11ax) + Bluetooth 5.0",
            "Audio & Speakers": "BANG & OLUFSEN Dual Stereo Speakers",
            "Battery": "Up to 11.5 hours (approx. 45.8Wh)",
            "Charger": "Yes",
            "Condition": "100% Clean",
            "Extras": "Face ID, Privacy Switch"
        }
    },
    {
        id: 12,
        name: "DELL PRECISION 5560 GAMING",
        category: "Laptops",
        price: 9500,
        image: "precision-5560.jpeg",
        hue: 210,
        featured: true,
        description: "Intel® Core™ i7, 32GB RAM, 512GB SSD. Suitable for gaming, programming and graphics design.",
        specs: {
            "Processor": "Intel® Core™ i7 | Base 2.50Ghz ~ Max Turbo 4.80Ghz | L2 Cache: 10mb | L3 Cache: 24.0mb",
            "Generation": "11th Gen",
            "Display": "15.6-inch FHD",
            "Memory": "32GB DDR4",
            "Storage": "512GB SSD",
            "Graphics": "Intel® (R) UHD (16GB) + 4GB Nvidia RTX A2000",
            "Keyboard": "Keyboard backlight",
            "Wireless": "Wi-Fi 6e AX1650 (2X2) 802.11ax + Bluetooth 5.0",
            "Audio & Speakers": "BANG & OLUFSEN Stereo Sound",
            "Battery": "56Wh, 3-cell",
            "Charger": "Yes",
            "Condition": "100% Clean",
            "Extras": "Windows 11 Home, Face ID, Fingerprint Sensor, Edgeless Screen"
        }
    },
    {
        id: 13,
        name: "ASUS ZENBOOK 14 GAMING",
        category: "Laptops",
        price: 6200,
        image: "asus-zenbook-14.jpeg",
        images: ["asus-zenbook-14.jpeg", "asus-zenbook-14-keys.jpeg", "asus-zenbook-14-ports.jpeg"],
        hue: 210,
        featured: false,
        description: "Intel® Core™ i5, 8GB RAM, 512GB SSD. Suitable for light gaming.",
        specs: {
            "Processor": "Intel® Core™ i5 | Base 1.80GHz ~ Max Turbo 3.90GHz | L3 Cache: 6.0mb",
            "Generation": "8th Gen",
            "Display": "14-inch FHD",
            "Memory": "8GB DDR4",
            "Storage": "512GB SSD",
            "Graphics": "2GB Nvidia Geforce MX250",
            "Keyboard": "Keyboard backlight",
            "Wireless": "Wi-Fi 5 + Bluetooth",
            "Battery": "50Wh, 3-cell",
            "Charger": "Yes",
            "Condition": "100% Clean",
            "Extras": "Windows 11, Screenpad (Touchpad Display)"
        }
    },
    {
        id: 14,
        name: "Laptop Backpack",
        category: "Bags",
        price: 250,
        image: "bags-2.jpeg",
        hue: 30,
        featured: true,
        description: "A practical backpack designed to carry your laptop and everyday essentials."
    },
    {
        id: 15,
        name: "Laptop Backpack",
        category: "Bags",
        price: 250,
        image: "bags-3.jpeg",
        hue: 30,
        featured: false,
        description: "A practical backpack designed to carry your laptop and everyday essentials."
    },
    {
        id: 16,
        name: "HP Wireless Mouse - Black, White, Grey",
        category: "Accessories",
        price: 120,
        image: "wireless-mouse.jpeg",
        hue: 160,
        featured: true,
        description: "Compact wireless mouse for comfortable everyday laptop use."
    },
    {

        id: 17,
        name: "Ram Stick",
        category: "Accessories",
        price: 320,
        image: "ram.jpeg",
        hue: 160,
        featured: true,
        description: "DDR4 Ram Sticks",
        specs: {
            "Capacity": "4GB"
        }
    },
    {
        id: 18,
        name: "Ram Stick",
        category: "Accessories",
        price: 520,
        image: "ram.jpeg",
        hue: 160,
        featured: true,
        description: "DDR4 Ram Sticks",
        specs: {
            "Capacity": "8GB"
        }
    },
    {
        id: 19,
        name: "Ram Stick",
        category: "Accessories",
        price: 1100,
        image: "ram.jpeg",
        hue: 160,
        featured: true,
        description: "DDR4 Ram Sticks",
        specs: {
            "Capacity": "16GB"
        }
    }
];

// Make the list of categories automatically from the products.
let CATEGORIES = [...new Set(PRODUCTS.map(p => p.category))];

// Turns a number into money text, e.g. 9000 becomes "GHS 9,000.00".
function formatPrice(n) {
    return "GHS " + Number(n).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// The price a customer actually pays: the sale price if there is one.
function currentPrice(p) {
    return p.salePrice ?? p.price;
}

// Price markup: sale price in accent colour with the old price crossed out.
function priceHTML(p) {
    if (p.salePrice) {
        return `<span class="price price-sale">${formatPrice(p.salePrice)}</span>
                <s class="price-old">${formatPrice(p.price)}</s>`;
    }
    return `<span class="price">${formatPrice(p.price)}</span>`;
}

// Builds the image area for a product.
function productMedia(p, imgSrc = p.image) {
    if (imgSrc) {
        return `<img src="${imgSrc}" alt="${p.name}" loading="lazy" data-hue="${p.hue}" data-initial="${p.name.charAt(0)}">`;
    }
    return `<div class="placeholder" style="--h:${p.hue}" aria-hidden="true">${p.name.charAt(0)}</div>`;
}

// Out-of-stock helpers: a product is sold out when its stock is exactly 0.
function isSoldOut(p) {
    return p.stockQuantity !== undefined && p.stockQuantity !== null && Number(p.stockQuantity) === 0;
}

// Corner badge: "Out of stock" wins over "Sale".
function badgeHTML(p) {
    if (isSoldOut(p)) return `<span class="sale-tag stock-tag">Out of stock</span>`;
    return p.salePrice ? `<span class="sale-tag">Sale</span>` : "";
}

// Add to cart button, or a disabled "Out of stock" button.
function addButtonHTML(p, cls) {
    if (isSoldOut(p)) {
        return `<button type="button" class="${cls}" disabled aria-disabled="true">Out of stock</button>`;
    }
    return `<button type="button" class="${cls}" data-add="${p.id}">Add to cart</button>`;
}
// Builds the HTML for product card
function productCard(p) {
    const specBadge = p.specs && p.specs.Capacity
        ? `<span class="card-spec">${p.specs.Capacity}</span>`
        : "";
    return `
    <article class="card">
        <a class="card-media" href="product.html?id=${p.id}" aria-label="View ${p.name}">
            ${productMedia(p)}
            ${badgeHTML(p)}
        </a>
        <div class="card-body">
            <div class="card-meta">
                <p class="card-cat">${p.category}</p>
                ${specBadge}
            </div>
            <h3 class="card-title"><a href="product.html?id=${p.id}">${p.name}</a></h3>
            <p class="card-desc">${p.description}</p>
            <div class="card-foot">
                <span class="price-wrap">${priceHTML(p)}</span>
                ${addButtonHTML(p, "btn btn-small")}
            </div>
        </div>
    </article>`;
}

// lettered placeholder
document.addEventListener("error", e => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.initial) return;
    const ph = document.createElement("div");
    ph.className = "placeholder";
    ph.style.setProperty("--h", img.dataset.hue);
    ph.setAttribute("aria-hidden", "true");
    ph.textContent = img.dataset.initial;
    img.replaceWith(ph);
}, true);
