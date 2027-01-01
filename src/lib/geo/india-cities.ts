/**
 * Built-in Indian city-centre reference coordinates for fast, zero-network
 * manual city resolution and honest city-level distance approximation.
 *
 * IMPORTANT: Every entry here is strictly `precisionLevel: "city_center"`.
 * UI always labels distances computed from these points as approximate
 * city-centre distances, never exact office distances.
 */
export interface IndianCityReference {
  slug: string;
  city: string;
  state: string;
  lat: number;
  lon: number;
  aliases?: string[];
}

export const INDIA_CITY_CENTERS: IndianCityReference[] = [
  { slug: "bengaluru", city: "Bengaluru", state: "Karnataka", lat: 12.9716, lon: 77.5946, aliases: ["bangalore", "blr"] },
  { slug: "hyderabad", city: "Hyderabad", state: "Telangana", lat: 17.385, lon: 78.4867, aliases: ["hyd", "secunderabad"] },
  { slug: "pune", city: "Pune", state: "Maharashtra", lat: 18.5204, lon: 73.8567, aliases: ["pimpri", "chinchwad", "pcmc"] },
  { slug: "mumbai", city: "Mumbai", state: "Maharashtra", lat: 19.076, lon: 72.8777, aliases: ["bombay", "navi mumbai", "thane"] },
  { slug: "delhi-ncr", city: "Delhi NCR", state: "Delhi / NCR", lat: 28.6139, lon: 77.209, aliases: ["delhi", "new delhi", "ncr"] },
  { slug: "chennai", city: "Chennai", state: "Tamil Nadu", lat: 13.0827, lon: 80.2707, aliases: ["madras"] },
  { slug: "noida", city: "Noida", state: "Uttar Pradesh", lat: 28.5355, lon: 77.391, aliases: ["greater noida"] },
  { slug: "gurugram", city: "Gurugram", state: "Haryana", lat: 28.4595, lon: 77.0266, aliases: ["gurgaon"] },
  { slug: "ahmedabad", city: "Ahmedabad", state: "Gujarat", lat: 23.0225, lon: 72.5714, aliases: ["gandhinagar"] },
  { slug: "kolkata", city: "Kolkata", state: "West Bengal", lat: 22.5726, lon: 88.3639, aliases: ["calcutta", "howrah"] },
  { slug: "kochi", city: "Kochi", state: "Kerala", lat: 9.9312, lon: 76.2673, aliases: ["cochin", "ernakulam"] },
  { slug: "jaipur", city: "Jaipur", state: "Rajasthan", lat: 26.9124, lon: 75.7873 },
  { slug: "coimbatore", city: "Coimbatore", state: "Tamil Nadu", lat: 11.0168, lon: 76.9558 },
  { slug: "indore", city: "Indore", state: "Madhya Pradesh", lat: 22.7196, lon: 75.8577 },
  { slug: "mysuru", city: "Mysuru", state: "Karnataka", lat: 12.2958, lon: 76.6394, aliases: ["mysore"] },
  { slug: "mangaluru", city: "Mangaluru", state: "Karnataka", lat: 12.9141, lon: 74.856, aliases: ["mangalore"] },
  { slug: "udupi", city: "Udupi", state: "Karnataka", lat: 13.3409, lon: 74.7421, aliases: ["manipal"] },
  { slug: "hubballi", city: "Hubballi", state: "Karnataka", lat: 15.3647, lon: 75.124, aliases: ["hubli", "dharwad"] },
  { slug: "belagavi", city: "Belagavi", state: "Karnataka", lat: 15.8497, lon: 74.4977, aliases: ["belgaum"] },
  { slug: "thiruvananthapuram", city: "Thiruvananthapuram", state: "Kerala", lat: 8.5241, lon: 76.9366, aliases: ["trivandrum"] },
  { slug: "kozhikode", city: "Kozhikode", state: "Kerala", lat: 11.2588, lon: 75.7804, aliases: ["calicut"] },
  { slug: "thrissur", city: "Thrissur", state: "Kerala", lat: 10.5276, lon: 76.2144 },
  { slug: "visakhapatnam", city: "Visakhapatnam", state: "Andhra Pradesh", lat: 17.6868, lon: 83.2185, aliases: ["vizag"] },
  { slug: "vijayawada", city: "Vijayawada", state: "Andhra Pradesh", lat: 16.5062, lon: 80.648 },
  { slug: "tirupati", city: "Tirupati", state: "Andhra Pradesh", lat: 13.6288, lon: 79.4192 },
  { slug: "warangal", city: "Warangal", state: "Telangana", lat: 17.9689, lon: 79.5941 },
  { slug: "nagpur", city: "Nagpur", state: "Maharashtra", lat: 21.1458, lon: 79.0882 },
  { slug: "nashik", city: "Nashik", state: "Maharashtra", lat: 19.9975, lon: 73.7898 },
  { slug: "surat", city: "Surat", state: "Gujarat", lat: 21.1702, lon: 72.8311 },
  { slug: "vadodara", city: "Vadodara", state: "Gujarat", lat: 22.3072, lon: 73.1812, aliases: ["baroda"] },
  { slug: "rajkot", city: "Rajkot", state: "Gujarat", lat: 22.3039, lon: 70.8022 },
  { slug: "bhopal", city: "Bhopal", state: "Madhya Pradesh", lat: 23.2599, lon: 77.4126 },
  { slug: "gwalior", city: "Gwalior", state: "Madhya Pradesh", lat: 26.2183, lon: 78.1828 },
  { slug: "jabalpur", city: "Jabalpur", state: "Madhya Pradesh", lat: 23.1815, lon: 79.9864 },
  { slug: "lucknow", city: "Lucknow", state: "Uttar Pradesh", lat: 26.8467, lon: 80.9462 },
  { slug: "kanpur", city: "Kanpur", state: "Uttar Pradesh", lat: 26.4499, lon: 80.3319 },
  { slug: "varanasi", city: "Varanasi", state: "Uttar Pradesh", lat: 25.3176, lon: 82.9739 },
  { slug: "agra", city: "Agra", state: "Uttar Pradesh", lat: 27.1767, lon: 78.0081 },
  { slug: "ghaziabad", city: "Ghaziabad", state: "Uttar Pradesh", lat: 28.6692, lon: 77.4538 },
  { slug: "faridabad", city: "Faridabad", state: "Haryana", lat: 28.4089, lon: 77.3178 },
  { slug: "chandigarh", city: "Chandigarh", state: "Chandigarh", lat: 30.7333, lon: 76.7794, aliases: ["mohali", "panchkula"] },
  { slug: "amritsar", city: "Amritsar", state: "Punjab", lat: 31.634, lon: 74.8723 },
  { slug: "ludhiana", city: "Ludhiana", state: "Punjab", lat: 30.901, lon: 75.8573 },
  { slug: "dehradun", city: "Dehradun", state: "Uttarakhand", lat: 30.3165, lon: 78.0322 },
  { slug: "patna", city: "Patna", state: "Bihar", lat: 25.5941, lon: 85.1376 },
  { slug: "ranchi", city: "Ranchi", state: "Jharkhand", lat: 23.3441, lon: 85.3096 },
  { slug: "raipur", city: "Raipur", state: "Chhattisgarh", lat: 21.2514, lon: 81.6296 },
  { slug: "bhubaneswar", city: "Bhubaneswar", state: "Odisha", lat: 20.2961, lon: 85.8245 },
  { slug: "guwahati", city: "Guwahati", state: "Assam", lat: 26.1445, lon: 91.7362 },
  { slug: "duliajan", city: "Duliajan", state: "Assam", lat: 27.3676, lon: 95.3219 },
  { slug: "shillong", city: "Shillong", state: "Meghalaya", lat: 25.5788, lon: 91.8933, aliases: ["umiam"] },
  { slug: "panaji", city: "Panaji", state: "Goa", lat: 15.4909, lon: 73.8278, aliases: ["goa"] },
  { slug: "madurai", city: "Madurai", state: "Tamil Nadu", lat: 9.9252, lon: 78.1198 },
  { slug: "tiruchirappalli", city: "Tiruchirappalli", state: "Tamil Nadu", lat: 10.7905, lon: 78.7047, aliases: ["trichy"] },
  { slug: "salem", city: "Salem", state: "Tamil Nadu", lat: 11.6643, lon: 78.146 },
  { slug: "hosur", city: "Hosur", state: "Tamil Nadu", lat: 12.7409, lon: 77.8253 },
  { slug: "jodhpur", city: "Jodhpur", state: "Rajasthan", lat: 26.2389, lon: 73.0243 },
  { slug: "udaipur", city: "Udaipur", state: "Rajasthan", lat: 24.5854, lon: 73.7125 },
];

function normalizeQuery(input: string): string {
  return input
    .toLowerCase()
    .replace(/,\s*india$/i, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function lookupIndianCityCenter(rawQuery: string): IndianCityReference | null {
  const q = normalizeQuery(rawQuery);
  if (!q) return null;

  for (const entry of INDIA_CITY_CENTERS) {
    const cityNorm = normalizeQuery(entry.city);
    const cityState = normalizeQuery(`${entry.city} ${entry.state}`);
    if (q === cityNorm || q === entry.slug.replace(/-/g, " ") || q === cityState) {
      return entry;
    }
    if (entry.aliases?.some((a) => q === normalizeQuery(a))) {
      return entry;
    }
  }
  return null;
}

export function getIndianCityCenterBySlug(slug: string): IndianCityReference | null {
  return INDIA_CITY_CENTERS.find((c) => c.slug === slug) ?? null;
}
