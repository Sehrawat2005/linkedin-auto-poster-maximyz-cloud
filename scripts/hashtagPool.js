// Curated hashtag pools, one per content category this page posts about: "AWS"
// (for the AWS-priority posts) plus every industry in CASE_STUDY_INDUSTRIES
// (discoverTopic.js). Each has a "broad" set (high-volume, high-competition -
// gets you into big feeds) and a "niche" set (lower-volume, more specific -
// easier to actually rank/get seen in). Giving the model real material to mix
// from, on top of the recent-hashtag avoid-list, is what actually varies the
// output instead of it free-associating the same 5-6 tags every time.
const HASHTAG_POOLS = {
  AWS: {
    broad: ["aws", "amazonwebservices", "cloudcomputing", "cloud"],
    niche: ["awslambda", "awscertified", "cloudarchitecture", "infrastructureascode", "cloudnative", "devops", "awscommunity", "ec2"],
  },
  "e-commerce & retail": {
    broad: ["ecommerce", "retail", "retailtech", "onlineshopping"],
    niche: ["ecommercegrowth", "retailinnovation", "omnichannel", "digitalcommerce", "retailtechnology", "customerexperience"],
  },
  healthcare: {
    broad: ["healthcare", "healthtech", "digitalhealth", "healthcareinnovation"],
    niche: ["healthit", "telehealth", "healthcaretechnology", "patientexperience", "hipaacompliance", "healthdata"],
  },
  "financial services & fintech": {
    broad: ["fintech", "financialservices", "banking", "finance"],
    niche: ["digitalbanking", "fintechinnovation", "paymentsecurity", "regtech", "financialtechnology", "fraudprevention"],
  },
  manufacturing: {
    broad: ["manufacturing", "industry40", "smartmanufacturing", "manufacturingtech"],
    niche: ["iiot", "supplychaintech", "factoryautomation", "digitaltransformation", "predictivemaintenance", "leanmanufacturing"],
  },
  "logistics & supply chain": {
    broad: ["logistics", "supplychain", "supplychainmanagement", "logisticstech"],
    niche: ["freighttech", "warehouseautomation", "supplychainvisibility", "lastmiledelivery", "fleetmanagement", "inventorymanagement"],
  },
  "real estate & property management": {
    broad: ["realestate", "proptech", "propertymanagement", "realestatetech"],
    niche: ["smartbuildings", "realestateinnovation", "tenantexperience", "facilitiesmanagement", "realestatetechnology", "propertytech"],
  },
  "education & e-learning": {
    broad: ["edtech", "elearning", "education", "onlinelearning"],
    niche: ["edtechinnovation", "digitallearning", "educationtechnology", "learningplatforms", "higheredtech", "studentexperience"],
  },
  "hospitality & travel": {
    broad: ["hospitality", "traveltech", "hotels", "traveltechnology"],
    niche: ["guestexperience", "hospitalitytech", "hotelmanagement", "traveltrends", "hospitalityinnovation", "contactlesstravel"],
  },
  "legal services": {
    broad: ["legaltech", "lawfirm", "legalindustry", "legaltechnology"],
    niche: ["legalinnovation", "lawfirmtechnology", "legaloperations", "contractautomation", "compliancetech", "legalai"],
  },
  "media & entertainment": {
    broad: ["mediatech", "entertainment", "streaming", "digitalmedia"],
    niche: ["mediaindustry", "contentplatforms", "streamingtechnology", "mediainnovation", "ottplatforms", "digitalcontent"],
  },
  "professional services & consulting": {
    broad: ["consulting", "professionalservices", "businessconsulting", "consultingindustry"],
    niche: ["digitaltransformation", "businessefficiency", "consultingtechnology", "operationalexcellence", "clientexperience", "processautomation"],
  },
  "startups & SaaS": {
    broad: ["startups", "saas", "startuplife", "saasstartup"],
    niche: ["startupgrowth", "saasdevelopment", "techstartups", "productled", "startupecosystem", "b2bsaas"],
  },
};

function formatPool({ broad, niche }) {
  return `  broad: ${broad.map((h) => `#${h}`).join(" ")}\n  niche: ${niche.map((h) => `#${h}`).join(" ")}`;
}

// For a known category (AWS, or a specific industry) - gives the model a
// tightly scoped, directly relevant pool instead of the whole table.
function formatPoolForCategory(category) {
  const pool = HASHTAG_POOLS[category];
  if (!pool) return "";
  return formatPool(pool);
}

// For custom/on-demand topics where the category isn't known up front - shows
// every category's pool so the model can pick whichever fits the topic.
function formatAllPoolsForPrompt() {
  return Object.entries(HASHTAG_POOLS)
    .map(([category, pool]) => `${category}:\n${formatPool(pool)}`)
    .join("\n");
}

module.exports = { HASHTAG_POOLS, formatPoolForCategory, formatAllPoolsForPrompt };
