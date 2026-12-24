import type { Country, District, Region, School } from "@/lib/types";

/**
 * Countries the platform serves (spec section 4.1): Ghana, the first, and Mozambique.
 * Nigeria and Côte d'Ivoire are ready for schools too; in the demo they have sample
 * schools, so analytics can compare countries.
 */
export const COUNTRIES: Country[] = [
  { id: "gh", code: "GH", name: "Ghana", currency: "GHS", regionLabel: "Region", districtLabel: "District", subregion: "West Africa", waec: ["JHS", "SHS"], bece: true, schoolCodeLabel: "GES EMIS code", dialCode: "+233", phoneDigits: [9, 9], trunkZero: true, calendarYear: false, semesterCategories: ["SHS", "TVET", "College", "University"], timezone: "Africa/Accra" },
  { id: "mz", code: "MZ", name: "Mozambique", currency: "MZN", regionLabel: "Province", districtLabel: "District", subregion: "Southern Africa", waec: null, bece: false, schoolCodeLabel: "Código da Escola", dialCode: "+258", phoneDigits: [8, 9], trunkZero: false, calendarYear: true, semesterCategories: ["College", "University"], timezone: "Africa/Maputo" },
  { id: "ng", code: "NG", name: "Nigeria", currency: "NGN", regionLabel: "State", districtLabel: "LGA", subregion: "West Africa", waec: ["SHS"], bece: false, schoolCodeLabel: "NEMIS school code", dialCode: "+234", phoneDigits: [8, 10], trunkZero: true, calendarYear: false, semesterCategories: ["College", "University"], timezone: "Africa/Lagos" },
  { id: "ci", code: "CI", name: "Côte d'Ivoire", currency: "XOF", regionLabel: "Region", districtLabel: "Department", subregion: "West Africa", waec: null, bece: false, schoolCodeLabel: "Code établissement", dialCode: "+225", phoneDigits: [10, 10], trunkZero: false, calendarYear: false, semesterCategories: ["College", "University"], timezone: "Africa/Abidjan" },
];
export const DEFAULT_COUNTRY = "gh";
/** For a country select, grouped by part of the continent. */
export const COUNTRY_OPTIONS = COUNTRIES.map((c) => ({ value: c.id, label: c.name, group: c.subregion }));

/** Every region, province and state of the countries served (spec section 4.1), Ghana's 16 first (2019 reorganisation). */
export const REGIONS: Region[] = [
  { id: "gar", countryId: "gh", name: "Greater Accra", capital: "Accra" },
  { id: "ash", countryId: "gh", name: "Ashanti", capital: "Kumasi" },
  { id: "cen", countryId: "gh", name: "Central", capital: "Cape Coast" },
  { id: "eas", countryId: "gh", name: "Eastern", capital: "Koforidua" },
  { id: "wes", countryId: "gh", name: "Western", capital: "Sekondi-Takoradi" },
  { id: "wno", countryId: "gh", name: "Western North", capital: "Sefwi Wiawso" },
  { id: "vol", countryId: "gh", name: "Volta", capital: "Ho" },
  { id: "oti", countryId: "gh", name: "Oti", capital: "Dambai" },
  { id: "nor", countryId: "gh", name: "Northern", capital: "Tamale" },
  { id: "sav", countryId: "gh", name: "Savannah", capital: "Damongo" },
  { id: "nea", countryId: "gh", name: "North East", capital: "Nalerigu" },
  { id: "uea", countryId: "gh", name: "Upper East", capital: "Bolgatanga" },
  { id: "uwe", countryId: "gh", name: "Upper West", capital: "Wa" },
  { id: "bon", countryId: "gh", name: "Bono", capital: "Sunyani" },
  { id: "boe", countryId: "gh", name: "Bono East", capital: "Techiman" },
  { id: "aha", countryId: "gh", name: "Ahafo", capital: "Goaso" },
  // Mozambique: all 10 provinces, and Maputo City, which has the status of a province.
  { id: "mz-cd", countryId: "mz", name: "Cabo Delgado", capital: "Pemba" },
  { id: "mz-ga", countryId: "mz", name: "Gaza", capital: "Xai-Xai" },
  { id: "mz-in", countryId: "mz", name: "Inhambane", capital: "Inhambane" },
  { id: "mz-ma", countryId: "mz", name: "Manica", capital: "Chimoio" },
  { id: "mz-mp", countryId: "mz", name: "Maputo", capital: "Matola" },
  { id: "mz-na", countryId: "mz", name: "Nampula", capital: "Nampula" },
  { id: "mz-ni", countryId: "mz", name: "Niassa", capital: "Lichinga" },
  { id: "mz-so", countryId: "mz", name: "Sofala", capital: "Beira" },
  { id: "mz-te", countryId: "mz", name: "Tete", capital: "Tete" },
  { id: "mz-za", countryId: "mz", name: "Zambézia", capital: "Quelimane" },
  { id: "mz-mc", countryId: "mz", name: "Maputo City", capital: "Maputo" },
  // Nigeria's 36 states and the Federal Capital Territory.
  { id: "ng-ab", countryId: "ng", name: "Abia", capital: "Umuahia" },
  { id: "ng-ad", countryId: "ng", name: "Adamawa", capital: "Yola" },
  { id: "ng-ak", countryId: "ng", name: "Akwa Ibom", capital: "Uyo" },
  { id: "ng-an", countryId: "ng", name: "Anambra", capital: "Awka" },
  { id: "ng-ba", countryId: "ng", name: "Bauchi", capital: "Bauchi" },
  { id: "ng-by", countryId: "ng", name: "Bayelsa", capital: "Yenagoa" },
  { id: "ng-be", countryId: "ng", name: "Benue", capital: "Makurdi" },
  { id: "ng-bo", countryId: "ng", name: "Borno", capital: "Maiduguri" },
  { id: "ng-cr", countryId: "ng", name: "Cross River", capital: "Calabar" },
  { id: "ng-de", countryId: "ng", name: "Delta", capital: "Asaba" },
  { id: "ng-eb", countryId: "ng", name: "Ebonyi", capital: "Abakaliki" },
  { id: "ng-ed", countryId: "ng", name: "Edo", capital: "Benin City" },
  { id: "ng-ek", countryId: "ng", name: "Ekiti", capital: "Ado-Ekiti" },
  { id: "ng-en", countryId: "ng", name: "Enugu", capital: "Enugu" },
  { id: "ng-fc", countryId: "ng", name: "Federal Capital Territory", capital: "Abuja" },
  { id: "ng-go", countryId: "ng", name: "Gombe", capital: "Gombe" },
  { id: "ng-im", countryId: "ng", name: "Imo", capital: "Owerri" },
  { id: "ng-ji", countryId: "ng", name: "Jigawa", capital: "Dutse" },
  { id: "ng-kd", countryId: "ng", name: "Kaduna", capital: "Kaduna" },
  { id: "ng-kn", countryId: "ng", name: "Kano", capital: "Kano" },
  { id: "ng-kt", countryId: "ng", name: "Katsina", capital: "Katsina" },
  { id: "ng-ke", countryId: "ng", name: "Kebbi", capital: "Birnin Kebbi" },
  { id: "ng-ko", countryId: "ng", name: "Kogi", capital: "Lokoja" },
  { id: "ng-kw", countryId: "ng", name: "Kwara", capital: "Ilorin" },
  { id: "ng-la", countryId: "ng", name: "Lagos", capital: "Ikeja" },
  { id: "ng-na", countryId: "ng", name: "Nasarawa", capital: "Lafia" },
  { id: "ng-ni", countryId: "ng", name: "Niger", capital: "Minna" },
  { id: "ng-og", countryId: "ng", name: "Ogun", capital: "Abeokuta" },
  { id: "ng-on", countryId: "ng", name: "Ondo", capital: "Akure" },
  { id: "ng-os", countryId: "ng", name: "Osun", capital: "Osogbo" },
  { id: "ng-oy", countryId: "ng", name: "Oyo", capital: "Ibadan" },
  { id: "ng-pl", countryId: "ng", name: "Plateau", capital: "Jos" },
  { id: "ng-ri", countryId: "ng", name: "Rivers", capital: "Port Harcourt" },
  { id: "ng-so", countryId: "ng", name: "Sokoto", capital: "Sokoto" },
  { id: "ng-ta", countryId: "ng", name: "Taraba", capital: "Jalingo" },
  { id: "ng-yo", countryId: "ng", name: "Yobe", capital: "Damaturu" },
  { id: "ng-za", countryId: "ng", name: "Zamfara", capital: "Gusau" },
  // Côte d'Ivoire's 2 autonomous districts without regions, and its 31 regions.
  { id: "ci-ab", countryId: "ci", name: "Abidjan", capital: "Abidjan" },
  { id: "ci-ya", countryId: "ci", name: "Yamoussoukro", capital: "Yamoussoukro" },
  { id: "ci-at", countryId: "ci", name: "Agnéby-Tiassa", capital: "Agboville" },
  { id: "ci-bf", countryId: "ci", name: "Bafing", capital: "Touba" },
  { id: "ci-bg", countryId: "ci", name: "Bagoué", capital: "Boundiali" },
  { id: "ci-bl", countryId: "ci", name: "Bélier", capital: "Yamoussoukro" },
  { id: "ci-br", countryId: "ci", name: "Béré", capital: "Mankono" },
  { id: "ci-bk", countryId: "ci", name: "Bounkani", capital: "Bouna" },
  { id: "ci-cv", countryId: "ci", name: "Cavally", capital: "Guiglo" },
  { id: "ci-fo", countryId: "ci", name: "Folon", capital: "Minignan" },
  { id: "ci-gk", countryId: "ci", name: "Gbêkê", capital: "Bouaké" },
  { id: "ci-gl", countryId: "ci", name: "Gbôklé", capital: "Sassandra" },
  { id: "ci-gh", countryId: "ci", name: "Gôh", capital: "Gagnoa" },
  { id: "ci-gt", countryId: "ci", name: "Gontougo", capital: "Bondoukou" },
  { id: "ci-gp", countryId: "ci", name: "Grands-Ponts", capital: "Dabou" },
  { id: "ci-gm", countryId: "ci", name: "Guémon", capital: "Duékoué" },
  { id: "ci-hb", countryId: "ci", name: "Hambol", capital: "Katiola" },
  { id: "ci-hs", countryId: "ci", name: "Haut-Sassandra", capital: "Daloa" },
  { id: "ci-if", countryId: "ci", name: "Iffou", capital: "Daoukro" },
  { id: "ci-id", countryId: "ci", name: "Indénié-Djuablin", capital: "Abengourou" },
  { id: "ci-kb", countryId: "ci", name: "Kabadougou", capital: "Odienné" },
  { id: "ci-me", countryId: "ci", name: "La Mé", capital: "Adzopé" },
  { id: "ci-ld", countryId: "ci", name: "Lôh-Djiboua", capital: "Divo" },
  { id: "ci-mr", countryId: "ci", name: "Marahoué", capital: "Bouaflé" },
  { id: "ci-mo", countryId: "ci", name: "Moronou", capital: "Bongouanou" },
  { id: "ci-nw", countryId: "ci", name: "Nawa", capital: "Soubré" },
  { id: "ci-nz", countryId: "ci", name: "N'Zi", capital: "Dimbokro" },
  { id: "ci-po", countryId: "ci", name: "Poro", capital: "Korhogo" },
  { id: "ci-sp", countryId: "ci", name: "San-Pédro", capital: "San-Pédro" },
  { id: "ci-sc", countryId: "ci", name: "Sud-Comoé", capital: "Aboisso" },
  { id: "ci-tc", countryId: "ci", name: "Tchologo", capital: "Ferkessédougou" },
  { id: "ci-tk", countryId: "ci", name: "Tonkpi", capital: "Man" },
  { id: "ci-wo", countryId: "ci", name: "Worodougou", capital: "Séguéla" },
];

const d = (regionId: string, names: string[]): District[] =>
  names.map((name) => ({
    id: `${regionId}-${name.toLowerCase().replace(/[^a-z]+/g, "-").replace(/-+$/, "")}`,
    regionId,
    name,
  }));

/**
 * Every district of every country, checked in December 2026 against the UN's
 * administrative lists (HDX, "COD-AB") and Wikipedia's. Ghana's and Nigeria's
 * written names vary: findDistrict accepts the common ones.
 */
export const DISTRICTS: District[] = [
  // Ghana's 261 metropolitan, municipal and district assemblies.
  ...d("gar", ["Ablekuma Central", "Ablekuma North", "Ablekuma West", "Accra Metro", "Ada East", "Ada West", "Adentan", "Ashaiman Municipal", "Ayawaso Central", "Ayawaso East", "Ayawaso North", "Ayawaso West", "Ga Central", "Ga East", "Ga North", "Ga South", "Ga West", "Korle Klottey", "Kpone-Katamanso", "Krowor Municipal", "La Dade-Kotopon", "La Nkwantanang-Madina", "Ledzokuku", "Ningo-Prampram", "Okaikwei North", "Shai-Osudoku", "Tema Metro", "Tema West", "Weija-Gbawe"]),
  ...d("ash", ["Adansi Asokwa", "Adansi North", "Adansi South", "Afigya Kwabre North", "Afigya Kwabre South", "Ahafo Ano North", "Ahafo Ano South East", "Ahafo Ano South West", "Akrofuom", "Amansie Central", "Amansie South", "Amansie West", "Asante Akim Central", "Asante Akim North", "Asante Akim South", "Asokore Mampong", "Asokwa Municipal", "Atwima Kwanwoma", "Atwima Mponua", "Atwima Nwabiagya", "Atwima Nwabiagya North", "Bekwai Municipal", "Bosome Freho", "Bosomtwe", "Ejisu Municipal", "Ejura-Sekyedumase", "Juaben Municipal", "Kumasi Metro", "Kwabre East", "Kwadaso Municipal", "Mampong Municipal", "Obuasi East", "Obuasi Municipal", "Offinso Municipal", "Offinso North", "Oforikrom Municipal", "Old Tafo", "Sekyere Afram Plains", "Sekyere Central", "Sekyere East", "Sekyere Kumawu", "Sekyere South", "Suame Municipal"]),
  ...d("cen", ["Abura-Asebu-Kwamankese", "Agona East", "Agona West", "Ajumako-Enyan-Essiam", "Asikuma-Odoben-Brakwa", "Assin Central", "Assin North", "Assin South", "Awutu Senya East", "Awutu Senya West", "Cape Coast Metro", "Effutu Municipal", "Ekumfi", "Gomoa Central", "Gomoa East", "Gomoa West", "KEEA Municipal", "Mfantseman", "Twifo Atti Morkwa", "Twifo Hemang Lower Denkyira", "Upper Denkyira East", "Upper Denkyira West"]),
  ...d("eas", ["Abuakwa North", "Abuakwa South", "Achiase", "Akuapem North", "Akuapem South", "Akyemansa", "Asene Manso Akroso", "Asuogyaman", "Atiwa East", "Atiwa West", "Ayensuano", "Birim Central", "Birim North", "Birim South", "Denkyembour", "Fanteakwa North", "Fanteakwa South", "Kwaebibirem Municipal", "Kwahu Afram Plains North", "Kwahu Afram Plains South", "Kwahu East", "Kwahu South", "Kwahu West", "Lower Manya Krobo", "New Juaben North", "New Juaben South", "Nsawam-Adoagyiri", "Okere", "Suhum Municipal", "Upper Manya Krobo", "Upper West Akim", "West Akim", "Yilo Krobo"]),
  ...d("wes", ["Ahanta West", "Effia-Kwesimintsim", "Ellembelle", "Jomoro Municipal", "Mpohor", "Nzema East", "Prestea-Huni Valley", "Sekondi-Takoradi Metro", "Shama", "Tarkwa-Nsuaem", "Wassa Amenfi Central", "Wassa Amenfi East", "Wassa Amenfi West", "Wassa East"]),
  ...d("wno", ["Aowin Municipal", "Bia East", "Bia West", "Bibiani-Anhwiaso-Bekwai", "Bodi", "Juaboso", "Sefwi Akontombra", "Sefwi Wiawso", "Suaman"]),
  ...d("vol", ["Adaklu", "Afadzato South", "Agotime Ziope", "Akatsi North", "Akatsi South", "Anloga", "Central Tongu", "Ho Municipal", "Ho West", "Hohoe Municipal", "Keta Municipal", "Ketu North", "Ketu South", "Kpando Municipal", "North Dayi", "North Tongu", "South Dayi", "South Tongu"]),
  ...d("oti", ["Biakoye", "Guan", "Jasikan", "Kadjebi", "Krachi East", "Krachi Nchumuru", "Krachi West", "Nkwanta North", "Nkwanta South"]),
  ...d("nor", ["Gushegu Municipal", "Karaga", "Kpandai", "Kumbungu", "Mion", "Nanton", "Nanumba North", "Nanumba South", "Saboba", "Sagnarigu Municipal", "Savelugu Municipal", "Tamale Metro", "Tatale-Sanguli", "Tolon", "Yendi Municipal", "Zabzugu"]),
  ...d("sav", ["Bole", "Central Gonja", "East Gonja", "North East Gonja", "North Gonja", "Sawla-Tuna-Kalba", "West Gonja"]),
  ...d("nea", ["Bunkpurugu-Nakpanduri", "Chereponi", "East Mamprusi", "Mamprugu Moagduri", "West Mamprusi", "Yunyoo-Nasuan"]),
  ...d("uea", ["Bawku Municipal", "Bawku West", "Binduri", "Bolgatanga East", "Bolgatanga Municipal", "Bongo", "Builsa North", "Builsa South", "Garu", "Kassena-Nankana", "Kassena-Nankana West", "Nabdam", "Pusiga", "Talensi", "Tempane"]),
  ...d("uwe", ["Daffiama-Bussie-Issa", "Jirapa Municipal", "Lambussie-Karni", "Lawra Municipal", "Nadowli-Kaleo", "Nandom Municipal", "Sissala East", "Sissala West", "Wa East", "Wa Municipal", "Wa West"]),
  ...d("bon", ["Banda", "Berekum Municipal", "Berekum West", "Dormaa Central", "Dormaa East", "Dormaa West", "Jaman North", "Jaman South", "Sunyani Municipal", "Sunyani West", "Tain", "Wenchi Municipal"]),
  ...d("boe", ["Atebubu-Amantin", "Kintampo North", "Kintampo South", "Nkoranza North", "Nkoranza South", "Pru East", "Pru West", "Sene East", "Sene West", "Techiman Municipal", "Techiman North"]),
  ...d("aha", ["Asunafo North", "Asunafo South", "Asutifi North", "Asutifi South", "Tano North", "Tano South"]),
  // Mozambique's 154 districts (Law 26/2013) and the 7 municipal districts of Maputo City.
  ...d("mz-cd", ["Ancuabe", "Balama", "Chiúre", "Ibo", "Macomia", "Mecúfi", "Meluco", "Metuge", "Mocímboa da Praia", "Montepuez", "Mueda", "Muidumbe", "Namuno", "Nangade", "Palma", "Pemba", "Quissanga"]),
  ...d("mz-ga", ["Bilene", "Chibuto", "Chicualacuala", "Chigubo", "Chókwè", "Chongoene", "Guijá", "Limpopo", "Mabalane", "Manjacaze", "Mapai", "Massangena", "Massingir", "Xai-Xai"]),
  ...d("mz-in", ["Funhalouro", "Govuro", "Homoíne", "Inhambane", "Inharrime", "Inhassoro", "Jangamo", "Mabote", "Massinga", "Maxixe", "Morrumbene", "Panda", "Vilanculos", "Zavala"]),
  ...d("mz-ma", ["Báruè", "Chimoio", "Gondola", "Guro", "Macate", "Machaze", "Macossa", "Manica", "Mossurize", "Sussundenga", "Tambara", "Vanduzi"]),
  ...d("mz-mp", ["Boane", "Magude", "Manhiça", "Marracuene", "Matola", "Matutuíne", "Moamba", "Namaacha"]),
  ...d("mz-na", ["Angoche", "Eráti", "Ilha de Moçambique", "Lalaua", "Larde", "Liúpo", "Malema", "Meconta", "Mecubúri", "Memba", "Mogincual", "Mogovolas", "Moma", "Monapo", "Mossuril", "Muecate", "Murrupula", "Nacala-a-Velha", "Nacala Porto", "Nacarôa", "Nampula", "Rapale", "Ribáuè"]),
  ...d("mz-ni", ["Chimbonila", "Cuamba", "Lago", "Lichinga", "Majune", "Mandimba", "Marrupa", "Maúa", "Mavago", "Mecanhelas", "Mecula", "Metarica", "Muembe", "N'gauma", "Nipepe", "Sanga"]),
  ...d("mz-so", ["Beira", "Búzi", "Caia", "Chemba", "Cheringoma", "Chibabava", "Dondo", "Gorongosa", "Machanga", "Maringué", "Marromeu", "Muanza", "Nhamatanda"]),
  ...d("mz-te", ["Angónia", "Cahora-Bassa", "Changara", "Chifunde", "Chiuta", "Dôa", "Macanga", "Magoé", "Marara", "Marávia", "Moatize", "Mutarara", "Tete", "Tsangano", "Zumbo"]),
  ...d("mz-za", ["Alto Molócue", "Chinde", "Derre", "Gilé", "Gurué", "Ile", "Inhassunge", "Luabo", "Lugela", "Maganja da Costa", "Milange", "Mocuba", "Mocubela", "Molumbo", "Mopeia", "Morrumbala", "Mulevala", "Namacurra", "Namarroi", "Nicoadala", "Pebane", "Quelimane"]),
  ...d("mz-mc", ["KaMpfumo", "Nlhamankulu", "KaMaxaquene", "KaMavota", "KaMubukwana", "KaTembe", "KaNyaka"]),
  // Nigeria's 774 local government areas.
  ...d("ng-ab", ["Aba North", "Aba South", "Arochukwu", "Bende", "Ikwuano", "Isiala Ngwa North", "Isiala Ngwa South", "Isuikwuato", "Obi Ngwa", "Ohafia", "Osisioma Ngwa", "Ugwunagbo", "Ukwa East", "Ukwa West", "Umu Nneochi", "Umuahia North", "Umuahia South"]),
  ...d("ng-ad", ["Demsa", "Fufore", "Ganye", "Girei", "Gombi", "Guyuk", "Hong", "Jada", "Lamurde", "Madagali", "Maiha", "Mayo-Belwa", "Michika", "Mubi North", "Mubi South", "Numan", "Shelleng", "Song", "Toungo", "Yola North", "Yola South"]),
  ...d("ng-ak", ["Abak", "Eastern Obolo", "Eket", "Esit Eket", "Essien Udim", "Etim Ekpo", "Etinan", "Ibeno", "Ibesikpo Asutan", "Ibiono Ibom", "Ika", "Ikono", "Ikot Abasi", "Ikot Ekpene", "Ini", "Itu", "Mbo", "Mkpat-Enin", "Nsit Atai", "Nsit Ibom", "Nsit Ubium", "Obot Akara", "Okobo", "Onna", "Oron", "Oruk Anam", "Udung Uko", "Ukanafun", "Uruan", "Urue-Offong/Oruko", "Uyo"]),
  ...d("ng-an", ["Aguata", "Anambra East", "Anambra West", "Anaocha", "Awka North", "Awka South", "Ayamelum", "Dunukofia", "Ekwusigo", "Idemili North", "Idemili South", "Ihiala", "Njikoka", "Nnewi North", "Nnewi South", "Ogbaru", "Onitsha North", "Onitsha South", "Orumba North", "Orumba South", "Oyi"]),
  ...d("ng-ba", ["Alkaleri", "Bauchi", "Bogoro", "Dambam", "Darazo", "Dass", "Gamawa", "Ganjuwa", "Giade", "Itas/Gadau", "Jama'are", "Katagum", "Kirfi", "Misau", "Ningi", "Shira", "Tafawa-Balewa", "Toro", "Warji", "Zaki"]),
  ...d("ng-by", ["Brass", "Ekeremor", "Kolokuma/Opokuma", "Nembe", "Ogbia", "Sagbama", "Southern Ijaw", "Yenagoa"]),
  ...d("ng-be", ["Ado", "Agatu", "Apa", "Buruku", "Gboko", "Guma", "Gwer East", "Gwer West", "Katsina-Ala", "Konshisha", "Kwande", "Logo", "Makurdi", "Obi", "Ogbadibo", "Ohimini", "Oju", "Okpokwu", "Oturkpo", "Tarka", "Ukum", "Ushongo", "Vandeikya"]),
  ...d("ng-bo", ["Abadam", "Askira/Uba", "Bama", "Bayo", "Biu", "Chibok", "Damboa", "Dikwa", "Gubio", "Guzamala", "Gwoza", "Hawul", "Jere", "Kaga", "Kala/Balge", "Konduga", "Kukawa", "Kwaya Kusar", "Mafa", "Magumeri", "Maiduguri", "Marte", "Mobbar", "Monguno", "Ngala", "Nganzai", "Shani"]),
  ...d("ng-cr", ["Abi", "Akamkpa", "Akpabuyo", "Bakassi", "Bekwarra", "Biase", "Boki", "Calabar Municipal", "Calabar South", "Etung", "Ikom", "Obanliku", "Obubra", "Obudu", "Odukpani", "Ogoja", "Yakurr", "Yala"]),
  ...d("ng-de", ["Aniocha North", "Aniocha South", "Bomadi", "Burutu", "Ethiope East", "Ethiope West", "Ika North East", "Ika South", "Isoko North", "Isoko South", "Ndokwa East", "Ndokwa West", "Okpe", "Oshimili North", "Oshimili South", "Patani", "Sapele", "Udu", "Ughelli North", "Ughelli South", "Ukwuani", "Uvwie", "Warri North", "Warri South", "Warri South West"]),
  ...d("ng-eb", ["Abakaliki", "Afikpo North", "Afikpo South", "Ebonyi", "Ezza North", "Ezza South", "Ikwo", "Ishielu", "Ivo", "Izzi", "Ohaozara", "Ohaukwu", "Onicha"]),
  ...d("ng-ed", ["Akoko-Edo", "Egor", "Esan Central", "Esan North East", "Esan South East", "Esan West", "Etsako Central", "Etsako East", "Etsako West", "Igueben", "Ikpoba-Okha", "Oredo", "Orhionmwon", "Ovia North East", "Ovia South West", "Owan East", "Owan West", "Uhunmwonde"]),
  ...d("ng-ek", ["Ado Ekiti", "Efon", "Ekiti East", "Ekiti South West", "Ekiti West", "Emure", "Gbonyin", "Ido-Osi", "Ijero", "Ikere", "Ikole", "Ilejemeje", "Irepodun/Ifelodun", "Ise/Orun", "Moba", "Oye"]),
  ...d("ng-en", ["Aninri", "Awgu", "Enugu East", "Enugu North", "Enugu South", "Ezeagu", "Igbo-Etiti", "Igbo-Eze North", "Igbo-Eze South", "Isi-Uzo", "Nkanu East", "Nkanu West", "Nsukka", "Oji-River", "Udenu", "Udi", "Uzo-Uwani"]),
  ...d("ng-fc", ["Abaji", "Abuja Municipal", "Bwari", "Gwagwalada", "Kuje", "Kwali"]),
  ...d("ng-go", ["Akko", "Balanga", "Billiri", "Dukku", "Funakaye", "Gombe", "Kaltungo", "Kwami", "Nafada", "Shongom", "Yamaltu/Deba"]),
  ...d("ng-im", ["Aboh-Mbaise", "Ahiazu-Mbaise", "Ehime-Mbano", "Ezinihitte", "Ideato North", "Ideato South", "Ihitte/Uboma", "Ikeduru", "Isiala Mbano", "Isu", "Mbaitoli", "Ngor-Okpala", "Njaba", "Nkwerre", "Nwangele", "Obowo", "Oguta", "Ohaji/Egbema", "Okigwe", "Onuimo", "Orlu", "Orsu", "Oru East", "Oru West", "Owerri Municipal", "Owerri North", "Owerri West"]),
  ...d("ng-ji", ["Auyo", "Babura", "Birnin Kudu", "Birniwa", "Buji", "Dutse", "Gagarawa", "Garki", "Gumel", "Guri", "Gwaram", "Gwiwa", "Hadejia", "Jahun", "Kafin Hausa", "Kaugama", "Kazaure", "Kiri Kasama", "Kiyawa", "Maigatari", "Malam Madori", "Miga", "Ringim", "Roni", "Sule-Tankarkar", "Taura", "Yankwashi"]),
  ...d("ng-kd", ["Birnin-Gwari", "Chikun", "Giwa", "Igabi", "Ikara", "Jaba", "Jema'a", "Kachia", "Kaduna North", "Kaduna South", "Kagarko", "Kajuru", "Kaura", "Kauru", "Kubau", "Kudan", "Lere", "Makarfi", "Sabon Gari", "Sanga", "Soba", "Zangon Kataf", "Zaria"]),
  ...d("ng-kn", ["Ajingi", "Albasu", "Bagwai", "Bebeji", "Bichi", "Bunkure", "Dala", "Dambatta", "Dawakin Kudu", "Dawakin Tofa", "Doguwa", "Fagge", "Gabasawa", "Garko", "Garun Mallam", "Gaya", "Gezawa", "Gwale", "Gwarzo", "Kabo", "Kano Municipal", "Karaye", "Kibiya", "Kiru", "Kumbotso", "Kunchi", "Kura", "Madobi", "Makoda", "Minjibir", "Nassarawa", "Rano", "Rimin Gado", "Rogo", "Shanono", "Sumaila", "Takai", "Tarauni", "Tofa", "Tsanyawa", "Tudun Wada", "Ungogo", "Warawa", "Wudil"]),
  ...d("ng-kt", ["Bakori", "Batagarawa", "Batsari", "Baure", "Bindawa", "Charanchi", "Dan Musa", "Dandume", "Danja", "Daura", "Dutsi", "Dutsin-Ma", "Faskari", "Funtua", "Ingawa", "Jibia", "Kafur", "Kaita", "Kankara", "Kankia", "Katsina", "Kurfi", "Kusada", "Mai'adua", "Malumfashi", "Mani", "Mashi", "Matazu", "Musawa", "Rimi", "Sabuwa", "Safana", "Sandamu", "Zango"]),
  ...d("ng-ke", ["Aleiro", "Arewa Dandi", "Argungu", "Augie", "Bagudo", "Birnin Kebbi", "Bunza", "Dandi", "Fakai", "Gwandu", "Jega", "Kalgo", "Koko/Besse", "Maiyama", "Ngaski", "Sakaba", "Shanga", "Suru", "Wasagu/Danko", "Yauri", "Zuru"]),
  ...d("ng-ko", ["Adavi", "Ajaokuta", "Ankpa", "Bassa", "Dekina", "Ibaji", "Idah", "Igalamela-Odolu", "Ijumu", "Kabba/Bunu", "Kogi", "Lokoja", "Mopa-Muro", "Ofu", "Ogori/Magongo", "Okehi", "Okene", "Olamaboro", "Omala", "Yagba East", "Yagba West"]),
  ...d("ng-kw", ["Asa", "Baruten", "Edu", "Ekiti", "Ifelodun", "Ilorin East", "Ilorin South", "Ilorin West", "Irepodun", "Isin", "Kaiama", "Moro", "Offa", "Oke-Ero", "Oyun", "Pategi"]),
  ...d("ng-la", ["Agege", "Ajeromi-Ifelodun", "Alimosho", "Amuwo-Odofin", "Apapa", "Badagry", "Epe", "Eti-Osa", "Ibeju-Lekki", "Ifako-Ijaiye", "Ikeja", "Ikorodu", "Kosofe", "Lagos Island", "Lagos Mainland", "Mushin", "Ojo", "Oshodi-Isolo", "Shomolu", "Surulere"]),
  ...d("ng-na", ["Akwanga", "Awe", "Doma", "Karu", "Keana", "Keffi", "Kokona", "Lafia", "Nasarawa", "Nasarawa-Eggon", "Obi", "Toto", "Wamba"]),
  ...d("ng-ni", ["Agaie", "Agwara", "Bida", "Borgu", "Bosso", "Chanchaga", "Edati", "Gbako", "Gurara", "Katcha", "Kontagora", "Lapai", "Lavun", "Magama", "Mariga", "Mashegu", "Mokwa", "Munya", "Paikoro", "Rafi", "Rijau", "Shiroro", "Suleja", "Tafa", "Wushishi"]),
  ...d("ng-og", ["Abeokuta North", "Abeokuta South", "Ado-Odo/Ota", "Ewekoro", "Ifo", "Ijebu East", "Ijebu North", "Ijebu North East", "Ijebu Ode", "Ikenne", "Imeko-Afon", "Ipokia", "Obafemi-Owode", "Odeda", "Odogbolu", "Ogun Waterside", "Remo North", "Sagamu", "Yewa North", "Yewa South"]),
  ...d("ng-on", ["Akoko North East", "Akoko North West", "Akoko South East", "Akoko South West", "Akure North", "Akure South", "Ese-Odo", "Idanre", "Ifedore", "Ilaje", "Ile Oluji/Okeigbo", "Irele", "Odigbo", "Okitipupa", "Ondo East", "Ondo West", "Ose", "Owo"]),
  ...d("ng-os", ["Aiyedaade", "Aiyedire", "Atakunmosa East", "Atakunmosa West", "Boluwaduro", "Boripe", "Ede North", "Ede South", "Egbedore", "Ejigbo", "Ife Central", "Ife East", "Ife North", "Ife South", "Ifedayo", "Ifelodun", "Ila", "Ilesa East", "Ilesa West", "Irepodun", "Irewole", "Isokan", "Iwo", "Obokun", "Odo-Otin", "Ola Oluwa", "Olorunda", "Oriade", "Orolu", "Osogbo"]),
  ...d("ng-oy", ["Afijio", "Akinyele", "Atiba", "Atisbo", "Egbeda", "Ibadan North", "Ibadan North East", "Ibadan North West", "Ibadan South East", "Ibadan South West", "Ibarapa Central", "Ibarapa East", "Ibarapa North", "Ido", "Irepo", "Iseyin", "Itesiwaju", "Iwajowa", "Kajola", "Lagelu", "Ogbomosho North", "Ogbomosho South", "Ogo Oluwa", "Olorunsogo", "Oluyole", "Ona-Ara", "Orelope", "Ori Ire", "Oyo East", "Oyo West", "Saki East", "Saki West", "Surulere"]),
  ...d("ng-pl", ["Barkin Ladi", "Bassa", "Bokkos", "Jos East", "Jos North", "Jos South", "Kanam", "Kanke", "Langtang North", "Langtang South", "Mangu", "Mikang", "Pankshin", "Qua'an Pan", "Riyom", "Shendam", "Wase"]),
  ...d("ng-ri", ["Abua/Odual", "Ahoada East", "Ahoada West", "Akuku Toru", "Andoni", "Asari-Toru", "Bonny", "Degema", "Eleme", "Emohua", "Etche", "Gokana", "Ikwerre", "Khana", "Obio/Akpor", "Ogba/Egbema/Ndoni", "Ogu/Bolo", "Okrika", "Omuma", "Opobo/Nkoro", "Oyigbo", "Port Harcourt", "Tai"]),
  ...d("ng-so", ["Binji", "Bodinga", "Dange-Shuni", "Gada", "Goronyo", "Gudu", "Gwadabawa", "Illela", "Isa", "Kebbe", "Kware", "Rabah", "Sabon Birni", "Shagari", "Silame", "Sokoto North", "Sokoto South", "Tambuwal", "Tangaza", "Tureta", "Wamako", "Wurno", "Yabo"]),
  ...d("ng-ta", ["Ardo-Kola", "Bali", "Donga", "Gashaka", "Gassol", "Ibi", "Jalingo", "Karim Lamido", "Kurmi", "Lau", "Sardauna", "Takum", "Ussa", "Wukari", "Yorro", "Zing"]),
  ...d("ng-yo", ["Bade", "Bursari", "Damaturu", "Fika", "Fune", "Geidam", "Gujba", "Gulani", "Jakusko", "Karasuwa", "Machina", "Nangere", "Nguru", "Potiskum", "Tarmuwa", "Yunusari", "Yusufari"]),
  ...d("ng-za", ["Anka", "Bakura", "Birnin Magaji/Kiyaw", "Bukkuyum", "Bungudu", "Gummi", "Gusau", "Kaura Namoda", "Maradun", "Maru", "Shinkafi", "Talata Mafara", "Tsafe", "Zurmi"]),
  // Côte d'Ivoire's 111 departments; Abidjan, a department of its own, by commune.
  ...d("ci-ab", ["Abobo", "Adjamé", "Anyama", "Attécoubé", "Bingerville", "Cocody", "Koumassi", "Marcory", "Plateau", "Port-Bouët", "Songon", "Treichville", "Yopougon"]),
  ...d("ci-ya", ["Attiégouakro", "Yamoussoukro"]),
  ...d("ci-at", ["Agboville", "Sikensi", "Taabo", "Tiassalé"]),
  ...d("ci-bf", ["Koro", "Ouaninou", "Touba"]),
  ...d("ci-bg", ["Boundiali", "Kouto", "Tengréla"]),
  ...d("ci-bl", ["Didiévi", "Djékanou", "Tiébissou", "Toumodi"]),
  ...d("ci-br", ["Dianra", "Kounahiri", "Mankono"]),
  ...d("ci-bk", ["Bouna", "Doropo", "Nassian", "Téhini"]),
  ...d("ci-cv", ["Bloléquin", "Guiglo", "Taï", "Toulépleu"]),
  ...d("ci-fo", ["Kaniasso", "Minignan"]),
  ...d("ci-gk", ["Béoumi", "Botro", "Bouaké", "Sakassou"]),
  ...d("ci-gl", ["Fresco", "Sassandra"]),
  ...d("ci-gh", ["Gagnoa", "Oumé"]),
  ...d("ci-gt", ["Bondoukou", "Koun-Fao", "Sandégué", "Tanda", "Transua"]),
  ...d("ci-gp", ["Dabou", "Grand-Lahou", "Jacqueville"]),
  ...d("ci-gm", ["Bangolo", "Duékoué", "Facobly", "Kouibly"]),
  ...d("ci-hb", ["Dabakala", "Katiola", "Niakaramandougou"]),
  ...d("ci-hs", ["Daloa", "Issia", "Vavoua", "Zoukougbeu"]),
  ...d("ci-if", ["Daoukro", "M'Bahiakro", "Ouellé", "Prikro"]),
  ...d("ci-id", ["Abengourou", "Agnibilékrou", "Bettié"]),
  ...d("ci-kb", ["Gbéléban", "Madinani", "Odienné", "Samatiguila", "Séguélon"]),
  ...d("ci-me", ["Adzopé", "Akoupé", "Alépé", "Yakassé-Attobrou"]),
  ...d("ci-ld", ["Divo", "Guitry", "Lakota"]),
  ...d("ci-mr", ["Bonon", "Bouaflé", "Gohitafla", "Sinfra", "Zuénoula"]),
  ...d("ci-mo", ["Arrah", "Bongouanou", "M'Batto"]),
  ...d("ci-nw", ["Buyo", "Guéyo", "Méagui", "Soubré"]),
  ...d("ci-nz", ["Bocanda", "Dimbokro", "Kouassi-Kouassikro"]),
  ...d("ci-po", ["Dikodougou", "Korhogo", "M'Bengué", "Sinématiali"]),
  ...d("ci-sp", ["San-Pédro", "Tabou"]),
  ...d("ci-sc", ["Aboisso", "Adiaké", "Grand-Bassam", "Tiapoum"]),
  ...d("ci-tc", ["Ferkessédougou", "Kong", "Ouangolodougou"]),
  ...d("ci-tk", ["Biankouma", "Danané", "Man", "Sipilou", "Zouan-Hounien"]),
  ...d("ci-wo", ["Kani", "Séguéla"]),
];

/** Towns used to name generated (aggregate-only) schools, keyed by district. */
export const DISTRICT_TOWNS: Record<string, string[]> = {
  "Accra Metro": ["Osu", "Adabraka", "Kaneshie", "Korle Bu", "Dansoman"],
  "Tema Metro": ["Tema", "Community 8", "Sakumono", "Kpone"],
  "La Dade-Kotopon": ["Labone", "Cantonments", "La"],
  "Ga East": ["Abokobi", "Dome", "Taifa"],
  Adentan: ["Adenta", "Ashaley Botwe", "Frafraha"],
  Ledzokuku: ["Teshie", "Nungua", "Burma Camp"],
  "Kumasi Metro": ["Adum", "Bantama", "Asafo", "Nhyiaeso", "Suame"],
  "Obuasi Municipal": ["Obuasi", "Tutuka", "Anyinam"],
  "Ejisu Municipal": ["Ejisu", "Juaben", "Kwamo"],
  "Asokore Mampong": ["Asokore", "Aboabo"],
  "Mampong Municipal": ["Mampong", "Nsuta"],
  "Cape Coast Metro": ["Cape Coast", "Abura", "Pedu"],
  "KEEA Municipal": ["Elmina", "Komenda"],
  Mfantseman: ["Saltpond", "Mankessim", "Anomabo"],
  "Awutu Senya East": ["Kasoa", "Opeikuma"],
  "New Juaben South": ["Koforidua", "Effiduase"],
  "Akuapem North": ["Akropong", "Mampong-Akuapem", "Larteh"],
  "Birim Central": ["Akim Oda", "Achiase"],
  "Kwahu West": ["Nkawkaw", "Mpraeso"],
  "Sekondi-Takoradi Metro": ["Takoradi", "Sekondi", "Kojokrom"],
  "Tarkwa-Nsuaem": ["Tarkwa", "Nsuaem"],
  "Ahanta West": ["Agona Nkwanta", "Dixcove"],
  "Sefwi Wiawso": ["Sefwi Wiawso", "Dwinase"],
  "Bibiani-Anhwiaso-Bekwai": ["Bibiani", "Sefwi Bekwai"],
  "Ho Municipal": ["Ho", "Sokode", "Klefe"],
  "Keta Municipal": ["Keta", "Anloga", "Abor"],
  "Hohoe Municipal": ["Hohoe", "Gbi"],
  "Ketu South": ["Aflao", "Denu"],
  "Krachi East": ["Dambai", "Asukawkaw"],
  "Nkwanta South": ["Nkwanta", "Brewaniase"],
  Jasikan: ["Jasikan", "Okadjakrom"],
  "Tamale Metro": ["Tamale", "Kalpohin", "Vittin"],
  "Yendi Municipal": ["Yendi", "Gnani"],
  "Savelugu Municipal": ["Savelugu", "Diare"],
  "West Gonja": ["Damongo", "Busunu"],
  "East Gonja": ["Salaga", "Kpandai"],
  Bole: ["Bole", "Tinga"],
  "East Mamprusi": ["Nalerigu", "Gambaga"],
  "West Mamprusi": ["Walewale", "Wulugu"],
  "Bolgatanga Municipal": ["Bolgatanga", "Zuarungu"],
  "Bawku Municipal": ["Bawku", "Missiga"],
  "Kassena-Nankana": ["Navrongo", "Paga"],
  "Wa Municipal": ["Wa", "Kperisi"],
  "Lawra Municipal": ["Lawra", "Eremon"],
  "Jirapa Municipal": ["Jirapa", "Ullo"],
  "Sunyani Municipal": ["Sunyani", "Abesim"],
  "Berekum Municipal": ["Berekum", "Jinijini"],
  "Dormaa Central": ["Dormaa Ahenkro", "Aboabo No. 2"],
  "Techiman Municipal": ["Techiman", "Tuobodom"],
  "Kintampo North": ["Kintampo", "Babatokuma"],
  "Atebubu-Amantin": ["Atebubu", "Amantin"],
  "Asunafo North": ["Goaso", "Mim"],
  "Asutifi North": ["Kenyasi", "Ntotroso"],
  "Tano South": ["Bechem", "Techimantia"],
};

/** A division name inside a sentence: "region", "state", but acronyms stay as they are ("LGA"). */
export const labelWord = (label: string) => (/^[A-Z]{2,}$/.test(label) ? label : label.toLowerCase());

/** "Ashanti Region", "Gaza Province" — but "Maputo City" and "Federal Capital Territory" already say what they are. */
export const regionTitle = (region: Pick<Region, "name" | "countryId">) => (/ (City|Territory)$/.test(region.name) ? region.name : `${region.name} ${countryById(region.countryId)?.regionLabel ?? "Region"}`);

/** How a name is compared: lower case, without accents, and hyphens, slashes and dots read as spaces, so "Zambezia" finds Zambézia and "Obio-Akpor" finds Obio/Akpor. */
const plain = (s: string | undefined) => (s ?? "").normalize("NFD").replace(/\p{M}/gu, "").replace(/[’‘`]/g, "'").replace(/[-–/_.]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

/** Other names of regions. */
export const REGION_SPELLINGS: Record<string, string> = { fct: "federal capital territory", abuja: "federal capital territory", nassarawa: "nasarawa", "brong ahafo": "bono", me: "la me" };

/** "Ashanti Region", "Província de Gaza", "Cidade de Maputo", "Lagos State", "Région du Poro", "District Autonome d'Abidjan". */
function plainRegion(name: string | undefined) {
  const city = /^cidade d[aeo] (.+)$/.exec(plain(name));
  if (city) return `${city[1]} city`;
  const written = plain(name).replace(/ (region|state|province)$/, "").replace(/^(provincia|region|district autonome) (d[aeou] la |d[aeou]s? |d')?/, "");
  return REGION_SPELLINGS[written] ?? written;
}

/** A region by the name a school might write. */
export function findRegion(name: string | undefined, countryId?: string): Region | undefined {
  const wanted = plainRegion(name);
  return REGIONS.find((r) => (!countryId || r.countryId === countryId) && plain(r.name) === wanted);
}

/** Other accepted spellings of districts: the statistics offices' and the UN's, older names, and the short forms people use. */
export const DISTRICT_SPELLINGS: Record<string, string> = {
  mandlakaze: "manjacaze",
  mandlakazi: "manjacaze",
  vilankulo: "vilanculos",
  vilankulos: "vilanculos",
  zumbu: "zumbo",
  nacala: "nacala porto",
  chamanculo: "nlhamankulu",
  nhlamankulo: "nlhamankulu",
  kamaxaqueni: "kamaxaquene",
  catembe: "katembe",
  inhaca: "kanyaka",
  adenta: "adentan",
  weija: "weija gbawe",
  mfantsiman: "mfantseman",
  "komenda edina eguafo abirem": "keea",
  "komenda edina eguafo abrem": "keea",
  abura: "abura asebu kwamankese",
  asikuma: "asikuma odoben brakwa",
  "assin foso": "assin central",
  "assin fosu": "assin central",
  "akuapim north": "akuapem north",
  "akwapim north": "akuapem north",
  "akwapem north": "akuapem north",
  "akuapim south": "akuapem south",
  "akwapim south": "akuapem south",
  "akwapem south": "akuapem south",
  "lower manya": "lower manya krobo",
  "upper manya": "upper manya krobo",
  "akyem mansa": "akyemansa",
  "berekum east": "berekum",
  dormaa: "dormaa central",
  nkoranza: "nkoranza south",
  "atwima nwabiagya south": "atwima nwabiagya",
  kwabre: "kwabre east",
  kumawu: "sekyere kumawu",
  "adansi akrofuom": "akrofuom",
  "kassena nankana east": "kassena nankana",
  "kasena nankana east": "kassena nankana",
  "kasena nankana west": "kassena nankana west",
  "kasena nankana": "kassena nankana",
  bolga: "bolgatanga",
  "bolga east": "bolgatanga east",
  gushiegu: "gushegu",
  sagnerigu: "sagnarigu",
  kumbumgu: "kumbungu",
  tatale: "tatale sanguli",
  sawla: "sawla tuna kalba",
  "gonja central": "central gonja",
  "mamprusi east": "east mamprusi",
  "nalerigu gambaga": "east mamprusi",
  nadowli: "nadowli kaleo",
  lambussie: "lambussie karni",
  takoradi: "sekondi takoradi",
  prestea: "prestea huni valley",
  tarkwa: "tarkwa nsuaem",
  "amenfi east": "wassa amenfi east",
  "amenfi central": "wassa amenfi central",
  "amenfi west": "wassa amenfi west",
  juabeso: "juaboso",
  akontombra: "sefwi akontombra",
  "afadjato south": "afadzato south",
  "agortime ziope": "agotime ziope",
  kpandu: "kpando",
  amac: "abuja",
  "abuja municipal area council": "abuja",
  "egbado north": "yewa north",
  "egbado south": "yewa south",
  ghari: "kunchi",
  afikpo: "afikpo north",
  edda: "afikpo south",
  aiyekire: "gbonyin",
  shagamu: "sagamu",
  somolu: "shomolu",
  ibeju: "ibeju lekki",
  "ifako ijaye": "ifako ijaiye",
  isiukwuato: "isuikwuato",
  umunneochi: "umu nneochi",
  yenegoa: "yenagoa",
  bekwara: "bekwarra",
  damban: "dambam",
  "ilesha east": "ilesa east",
  "ilesha west": "ilesa west",
  "atakumosa east": "atakunmosa east",
  "atakumosa west": "atakunmosa west",
  aiyedade: "aiyedaade",
  ayedaade: "aiyedaade",
  ayedire: "aiyedire",
  orire: "ori ire",
  okirika: "okrika",
  omumma: "omuma",
  "obia akpor": "obio akpor",
  wamakko: "wamako",
  isah: "isa",
  fufure: "fufore",
  "birnin magaji": "birnin magaji kiyaw",
  tarmua: "tarmuwa",
  muya: "munya",
  "kauran namoda": "kaura namoda",
  "zango kataf": "zangon kataf",
  "ile oluji": "ile oluji okeigbo",
  "karin lamido": "karim lamido",
};

/** "Sunyani Municipal Assembly", "Kumasi Metropolitan" and "Ikeja LGA" are Sunyani, Kumasi and Ikeja. */
const plainDistrict = (name: string | undefined) =>
  plain(name)
    .replace(/^(cidade|distrito|commune|departement) d([aeo]|u|es?) (la )?/, "")
    .replace(/( (municipal|metropolitan|metropolis|metro|district|municipality|assembly|department|lga|local government( area)?))+$/, "");

const DISTRICT_KEYS = new Map(DISTRICTS.map((x) => [x.id, plainDistrict(x.name)]));

/** A district by the name a school might write: "Chokwe", "Cidade da Beira", "Distrito de Mandlakaze". Without a region, only a name that is in one region of the country. */
export function findDistrict(name: string | undefined, regionId?: string, countryId?: string): District | undefined {
  const written = plainDistrict(name);
  if (!written) return undefined;
  const wanted = DISTRICT_SPELLINGS[written] ?? written;
  const found = DISTRICTS.filter((d) => (!regionId || d.regionId === regionId) && (!countryId || regionById(d.regionId)?.countryId === countryId) && DISTRICT_KEYS.get(d.id) === wanted);
  return found.length === 1 ? found[0] : undefined;
}

export const countryById = (id: string | undefined) => COUNTRIES.find((c) => c.id === id);
export const regionById = (id: string) => REGIONS.find((r) => r.id === id);
export const regionsOf = (countryId: string) => REGIONS.filter((r) => r.countryId === countryId);
/** A school's country: its own, else its region's, else Ghana (schools imported before countries existed). */
export const countryIdOf = (s: Pick<School, "countryId" | "regionId">) => s.countryId ?? regionById(s.regionId)?.countryId ?? DEFAULT_COUNTRY;
export const countryOf = (s: Pick<School, "countryId" | "regionId">) => countryById(countryIdOf(s))!;
/** Catalogue entries belong to one country's catalogue; entries from before countries existed are Ghana's. */
export const inCatalogueOf = (countryId: string) => (c: { countryId?: string }) => (c.countryId ?? DEFAULT_COUNTRY) === countryId;
export const districtById = (id: string) => DISTRICTS.find((x) => x.id === id);
/** "Accra Metro, Greater Accra, Ghana" — tolerant of schools imported without a location. */
export function locationLabel(s: { districtId: string; regionId: string; countryId?: string }): string {
  const c = countryOf(s);
  const d = districtById(s.districtId)?.name;
  const r = regionById(s.regionId)?.name;
  if (d && r) return `${d}, ${r}, ${c.name}`;
  if (r) return `${r}, ${c.name} · ${labelWord(c.districtLabel)} not set`;
  return `${c.name} · location not set`;
}

export const districtsOf =(regionId: string) => DISTRICTS.filter((x) => x.regionId === regionId);
