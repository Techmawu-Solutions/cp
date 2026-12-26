import type { CatalogueProgramme, CatalogueSubject, SchoolType } from "@/lib/types";

/** Stable catalogue IDs derived from codes, so seeded school records can link to them. */
export const catProgrammeId = (code: string) => `cat_p_${code}`;
export const catSubjectId = (code: string) => `cat_s_${code}`;

const P = (code: string, name: string, description: string): CatalogueProgramme => ({ id: catProgrammeId(code), code, name, description, active: true });
type Level = "B" | "J" | "S";
const LEVEL: Record<Level, SchoolType> = { B: "Primary", J: "JHS", S: "SHS" };

/** `levels` are the kinds of school that teach it: B(asic), J(HS), S(HS). */
const S = (code: string, name: string, levels: string, category: CatalogueSubject["category"], programmeCodes: string[] = []): CatalogueSubject => ({
  id: catSubjectId(code),
  code,
  name,
  category,
  programmeCodes,
  schoolCategories: [...levels].map((l) => LEVEL[l as Level]),
  description: category === "core" ? "Core subject taken by all students." : "Elective subject.",
  active: true,
});

/** No longer offered to schools; the demo's sample schools still teach some of them. */
const retired = (code: string, name: string, programmeCodes: string[]): CatalogueSubject => ({ ...S(code, name, "S", "elective", programmeCodes), active: false });

/** GES senior high school programmes (spec section 17). */
export const CATALOGUE_PROGRAMMES: CatalogueProgramme[] = [
  P("GSCI", "General Science", "Physics, Chemistry, Biology and Elective Mathematics."),
  P("GART", "General Arts", "Government, Literature, Economics, Geography, History and languages."),
  P("BUS", "Business", "Accounting, Business Management, Economics and Costing."),
  P("HEC", "Home Economics", "Food & Nutrition, Management in Living, Clothing & Textiles."),
  P("VART", "Visual Arts", "Graphic Design, Picture Making, Ceramics, Sculpture and Textiles."),
  P("AGRIC", "Agricultural Science", "General Agriculture, Animal Husbandry, Crop Husbandry and Chemistry."),
  P("TECH", "Technical", "Technical Drawing, Applied Electricity, Building Construction and Metalwork."),
  P("STEM", "STEM", "Science, Technology, Engineering and Mathematics with Computing and Robotics."),
];

/**
 * Ghana's subjects by kind of school, as on the Ministry of Education's
 * curriculum site (listed at edumawu.com/curriculum-resources; spec section
 * 17.1). Codes already in use stay with the subject that took over from the
 * old one: EMATH is now Additional Mathematics.
 */
export const CATALOGUE_SUBJECTS: CatalogueSubject[] = [
  // Taught at more than one kind of school
  S("ENG", "English Language", "BJS", "core"),
  S("MATH", "Mathematics", "BJS", "core"),
  S("SCI", "Science", "BJ", "core"),
  S("SOC", "Social Studies", "JS", "core"),
  S("RME", "Religious and Moral Education", "BJS", "core"),
  S("COMP", "Computing", "BJS", "elective", ["STEM"]),
  S("HIST", "History", "BS", "elective", ["GART"]),
  S("FRE", "French", "JS", "elective", ["GART"]),
  S("ARA", "Arabic", "JS", "elective", ["GART"]),
  // Ghanaian languages
  S("GLAK", "Ghanaian Language (Akuapem Twi)", "BJS", "elective", ["GART"]),
  S("TWI", "Ghanaian Language (Asante Twi)", "BJS", "elective", ["GART"]),
  S("GLDG", "Ghanaian Language (Dagaare)", "BJS", "elective", ["GART"]),
  S("GLDB", "Ghanaian Language (Dagbani)", "BJS", "elective", ["GART"]),
  S("GLDM", "Ghanaian Language (Dangme)", "BJS", "elective", ["GART"]),
  S("EWE", "Ghanaian Language (Ewe)", "BJS", "elective", ["GART"]),
  S("GLGA", "Ghanaian Language (Ga)", "BJS", "elective", ["GART"]),
  S("GLGO", "Ghanaian Language (Gonja)", "BJS", "elective", ["GART"]),
  S("GLGU", "Ghanaian Language (Gurene)", "BJS", "elective", ["GART"]),
  S("GLKA", "Ghanaian Language (Kasem)", "BJS", "elective", ["GART"]),
  S("GLMF", "Ghanaian Language (Mfante)", "BJS", "elective", ["GART"]),
  S("GLNZ", "Ghanaian Language (Nzema)", "BJS", "elective", ["GART"]),
  // Basic
  S("CART", "Creative Arts", "B", "core"),
  S("OWOP", "Our World and Our People", "B", "core"),
  S("PEB", "Physical Education", "B", "core"),
  // JHS
  S("CTEC", "Career Technology", "J", "core"),
  S("CAD", "Creative Arts and Design", "J", "core"),
  S("PEH", "Physical Education and Health", "J", "core"),
  // SHS
  S("ISCI", "General Science", "S", "core"),
  S("ICT", "Information and Communication Technology", "S", "core"),
  S("PE", "Physical Education and Health (Core)", "S", "core"),
  S("PEHE", "Physical Education and Health (Elective)", "S", "elective"),
  S("IENG", "Intervention English", "S", "elective"),
  S("IMAT", "Intervention Mathematics", "S", "elective"),
  S("PHY", "Physics", "S", "elective", ["GSCI", "STEM"]),
  S("CHEM", "Chemistry", "S", "elective", ["GSCI", "AGRIC", "STEM"]),
  S("BIO", "Biology", "S", "elective", ["GSCI", "STEM"]),
  S("EMATH", "Additional Mathematics", "S", "elective", ["GSCI", "BUS", "STEM", "TECH"]),
  S("BMED", "Biomedical Science", "S", "elective", ["STEM"]),
  S("AVIA", "Aviation and Aerospace Engineering", "S", "elective", ["STEM"]),
  S("ENGR", "Engineering", "S", "elective", ["STEM"]),
  S("MFGE", "Manufacturing Engineering", "S", "elective", ["STEM"]),
  S("ROBO", "Robotics", "S", "elective", ["STEM"]),
  S("GOV", "Government", "S", "elective", ["GART"]),
  S("LIT", "Literature in English", "S", "elective", ["GART"]),
  S("ECON", "Economics", "S", "elective", ["GART", "BUS"]),
  S("GEOG", "Geography", "S", "elective", ["GART"]),
  S("CRS", "Christian Religious Studies", "S", "elective", ["GART"]),
  S("IRS", "Islamic Religious Studies", "S", "elective", ["GART"]),
  S("SPA", "Spanish", "S", "elective", ["GART"]),
  S("MUS", "Music", "S", "elective", ["GART"]),
  S("PART", "Performing Arts", "S", "elective", ["GART"]),
  S("FACC", "Accounting", "S", "elective", ["BUS"]),
  S("BMGT", "Business Management", "S", "elective", ["BUS"]),
  S("FN", "Food and Nutrition", "S", "elective", ["HEC"]),
  S("MIL", "Management in Living", "S", "elective", ["HEC"]),
  S("CT", "Clothing and Textiles", "S", "elective", ["HEC"]),
  S("ADF", "Art and Design Foundation", "S", "elective", ["HEC", "VART"]),
  S("ADS", "Art and Design Studio", "S", "elective", ["VART"]),
  S("DCT", "Design and Communication Technology", "S", "elective", ["VART", "TECH"]),
  S("GAGRIC", "Agriculture", "S", "elective", ["AGRIC"]),
  S("AGSC", "Agricultural Science", "S", "elective", ["AGRIC"]),
  S("APPT", "Applied Technology", "S", "elective", ["TECH"]),
  S("AUTM", "Automotive and Metal Technology", "S", "elective", ["TECH"]),
  S("BCW", "Building Construction and Woodwork", "S", "elective", ["TECH"]),
  S("ELEC", "Electricals and Electronics Technology", "S", "elective", ["TECH"]),
  // Dropped from the curriculum
  retired("CACC", "Cost Accounting", ["BUS"]),
  retired("GKA", "General Knowledge in Art", ["HEC", "VART"]),
  retired("GD", "Graphic Design", ["VART"]),
  retired("PM", "Picture Making", ["VART"]),
  retired("CER", "Ceramics", ["VART"]),
  retired("SCUL", "Sculpture", ["VART"]),
  retired("ANH", "Animal Husbandry", ["AGRIC"]),
  retired("CROP", "Crop Husbandry", ["AGRIC"]),
  retired("TD", "Technical Drawing", ["TECH"]),
  retired("AE", "Applied Electricity", ["TECH"]),
  retired("BC", "Building Construction", ["TECH"]),
];
