import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PRODUCTS, auSoloShippingRate } from "../storefront/js/data.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = "https://nutrithrive.com.au";
const OUT = path.join(ROOT, "site", "google-merchant-feed.xml");

const products = [
  {
    id: "moringa-powder-100g",
    dataId: "moringa-powder",
    productType: "Moringa leaf powder",
    group: "moringa-powder",
    title: "NutriThrive Moringa Powder 100g",
    description: "Farm-grown, sun-dried moringa leaf powder. Packed in Truganina, with a published NMI nutrition analysis.",
    link: "/products/moringa-powder/100g/",
    size: "100g",
  },
  {
    id: "moringa-powder-200g",
    dataId: "moringa-200g",
    productType: "Moringa leaf powder",
    group: "moringa-powder",
    title: "NutriThrive Moringa Powder 200g",
    description: "Farm-grown, sun-dried moringa leaf powder. Packed in Truganina, with a published NMI nutrition analysis.",
    link: "/products/moringa-powder/200g/",
    size: "200g",
  },
  {
    id: "moringa-powder-400g",
    dataId: "moringa-400g",
    productType: "Moringa leaf powder",
    group: "moringa-powder",
    title: "NutriThrive Moringa Powder 400g",
    description: "Four 100g pouches of farm-grown, sun-dried moringa leaf powder. Packed in Truganina, with a published NMI nutrition analysis.",
    link: "/products/moringa-powder/",
    size: "400g",
    multipack: 4,
  },
  {
    id: "dried-curry-leaves-30g",
    dataId: "curry-leaves",
    productType: "Dried curry leaves",
    title: "NutriThrive Dried Curry Leaves 30g",
    description: "Whole dried curry leaves grown on our farm and packed in Truganina for curries, dal and tadka.",
    link: "/products/curry-leaves/",
    additionalImages: ["/assets/images/product_webp/dried-curry-leaves-texture.webp"],
  },
  {
    id: "darjeeling-black-tea-100g",
    dataId: "black-tea",
    productType: "Darjeeling loose leaf tea",
    title: "NutriThrive Darjeeling Black Tea 100g",
    description: "Loose-leaf Darjeeling black tea sourced from a family farm and packed in Truganina.",
    link: "/products/black-tea/",
    additionalImages: ["/assets/images/product_webp/darjeeling-black-tea-brewed.webp"],
  },
  {
    id: "moringa-soap-95g",
    dataId: "moringa-soap",
    productType: "Handmade soap",
    title: "NutriThrive Moringa Soap 95g",
    description: "Handmade moringa soap made in Australia and packed in Truganina.",
    link: "/products/moringa-soap/",
    additionalImages: ["/assets/images/product_webp/moringa-soap-texture.webp"],
  },
  {
    id: "moringa-curry-combo-pack",
    dataId: "combo-pack",
    productType: "Gift packs and bundles",
    title: "NutriThrive Moringa and Curry Leaves Combo Pack",
    description: "A 100g moringa powder pouch and a 30g dried curry leaves pack, packed together in Truganina.",
    link: "/products/combo-pack/",
    isBundle: true,
  },
  {
    id: "nutrithrive-gift-pack",
    dataId: "gift-pack",
    productType: "Gift packs and bundles",
    title: "NutriThrive Four Product Gift Pack",
    description: "Moringa powder, Darjeeling tea, dried curry leaves and handmade moringa soap in one gift pack.",
    link: "/products/gift-pack/",
    isBundle: true,
  },
];

const diwali = PRODUCTS.find((product) => product.id === "diwali-gift-box");
if (!diwali || !(Number(diwali.price) > 0) || !(Number(diwali.weight) > 0) || !diwali.href || !diwali.image) {
  throw new Error("diwali-gift-box needs a price, weight, link and image in storefront/js/data.js");
}
products.push({
  id: "diwali-gift-box",
  dataId: "diwali-gift-box",
  productType: "Gift packs and bundles",
  title: "NutriThrive Tea, Curry Leaf & Soap Gift Box: Darjeeling Tea, Curry Leaves and Handmade Soap",
  description: diwali.detail || diwali.benefit,
  link: diwali.href,
  image: diwali.image,
  price: `${Number(diwali.price).toFixed(2)} AUD`,
});

for (const product of products) {
  const source = PRODUCTS.find((item) => item.id === product.dataId);
  const weight = Number(source?.weight);
  if (!source || !(weight > 0)) {
    throw new Error(`Missing cart weight in storefront/js/data.js for feed item ${product.id} (${product.dataId})`);
  }
  if (!(Number(source.price) > 0)) throw new Error(`Invalid catalogue price for ${product.id}`);
  product.price = `${Number(source.price).toFixed(2)} AUD`;
  product.image = source.image;
  for (const image of [product.image, ...(product.additionalImages || [])]) {
    if (!/^\/assets\/images\/product_webp\/[a-z0-9-]+\.webp$/.test(image || "")
      || !fs.existsSync(path.join(ROOT, "site", image))) {
      throw new Error(`Feed image must exist in product_webp: ${product.id}: ${image}`);
    }
  }
  product.weight = weight;
  product.shippingRate = auSoloShippingRate(weight).toFixed(2);
}

function xml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function absolute(url) {
  return new URL(url, LIVE).href;
}

const renderItem = (product) => `    <item>
      <g:id>${xml(product.id)}</g:id>
      <g:title>${xml(product.title)}</g:title>
      <g:description>${xml(product.description)}</g:description>
      <g:link>${xml(absolute(product.link))}</g:link>
      <g:image_link>${xml(absolute(product.image))}</g:image_link>${(product.additionalImages || []).map((image) => `
      <g:additional_image_link>${xml(absolute(image))}</g:additional_image_link>`).join("") }
      <g:availability>in_stock</g:availability>
      <g:price>${xml(product.price)}</g:price>
      <g:condition>new</g:condition>
      <g:brand>NutriThrive</g:brand>
      <g:product_type>${xml(product.productType)}</g:product_type>
      <g:shipping_weight>${xml(product.weight)} g</g:shipping_weight>
      <g:shipping><g:country>AU</g:country><g:service>Standard</g:service><g:price>${xml(product.shippingRate)} AUD</g:price></g:shipping>
      <g:identifier_exists>no</g:identifier_exists>${product.group ? `
      <g:item_group_id>${xml(product.group)}</g:item_group_id>` : ""}${product.size ? `
      <g:size>${xml(product.size)}</g:size>` : ""}${product.multipack ? `
      <g:multipack>${xml(product.multipack)}</g:multipack>` : ""}${product.isBundle ? `
      <g:is_bundle>yes</g:is_bundle>` : ""}
    </item>`;
const items = products.map(renderItem).join("\n");

const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">
  <channel>
    <title>NutriThrive products</title>
    <link>${LIVE}/products/</link>
    <description>NutriThrive product feed for Google Merchant Center</description>
${items}
  </channel>
</rss>
`;

fs.writeFileSync(OUT, feed);
console.log(`Wrote ${path.relative(ROOT, OUT)} with ${products.length} products.`);

// Manage the existing automatically discovered soap offer from an explicit source.
// Keep its Merchant ID and product URL stable so Google replaces the discovered
// entry rather than creating a second offer. The account connects this file to
// English / AU / free online listings only.
const soap = products.find((product) => product.dataId === "moringa-soap");
const soapSource = PRODUCTS.find((product) => product.id === "moringa-soap");
if (!soap || soap.price !== `${Number(soapSource.price).toFixed(2)} AUD` || !soap.image.startsWith("/assets/images/product_webp/")) {
  throw new Error("Soap feed price and product image must match the storefront catalogue");
}
const soapFeed = feed.slice(0, feed.indexOf("    <item>"))
  + renderItem({ ...soap, id: "nt-soap-95g" })
  + "\n  </channel>\n</rss>\n";
fs.writeFileSync(path.join(ROOT, "site", "google-merchant-soap.xml"), soapFeed);
console.log("Wrote site/google-merchant-soap.xml for the existing soap offer, with catalogue delivery weight.");

// Compatibility export for the eight offers in the existing AU manual source.
// Do not connect the generic feed as a second primary source: its IDs differ.
// Soap remains managed by its separate scheduled source.
const existingAuIds = {
  'moringa-powder': 'NT-MOR-100G',
  'moringa-200g': 'NT-MOR-200G',
  'moringa-400g': 'NT-MOR-400G',
  'curry-leaves': 'NT-CUR-30G',
  'black-tea': 'NT-TEA-DAR',
  'combo-pack': 'NT-COMBO',
  'gift-pack': 'NT-GIFT-325G',
  'diwali-gift-box': 'NT-DIWALI-BOX',
};
const existingAuFeed = feed.slice(0, feed.indexOf('    <item>'))
  + products.filter(product => existingAuIds[product.dataId])
    .map(product => renderItem({ ...product, id: existingAuIds[product.dataId] })).join('\n')
  + '\n  </channel>\n</rss>\n';
fs.writeFileSync(path.join(ROOT, 'site', 'google-merchant-existing-au.xml'), existingAuFeed);
console.log('Wrote AU compatibility export: eight existing Merchant IDs; excludes separately managed soap.');
