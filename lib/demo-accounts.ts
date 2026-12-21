/** One-click personas for the prototype (password for all: "password"). */
export const DEMO_ACCOUNTS = [
  { email: "superadmin@katon360classroom.com", label: "Super Administrator", description: "Platform-wide: schools, RBAC, national analytics" },
  { email: "country.gh@katon360classroom.com", label: "Country Administrator", description: "Abena Darko · sets up and looks after Ghana's schools" },
  { email: "admin@ridgeview.edu.gh", label: "School Administrator", description: "Grace Asamoah · KATON School (semesters)" },
  { email: "eric.dzontoh@ridgeview.edu.gh", label: "Teacher", description: "Mr. Eric Dzontoh · ICT, KATON School" },
  { email: "john.mensah@ridgeview.edu.gh", label: "Student", description: "John Mensah · SHS 1A, KATON School" },
  { email: "admin@lakeside.edu.gh", label: "School Administrator (2nd tenant)", description: "Kwabena Owusu · Lakeside SHS (terms) · profile incomplete" },
  { email: "vacation@katon360classroom.com", label: "Vacation Classes Coordinator", description: "Bundles, registrations, payments, teacher matching" },
  { email: "akosua.mensah@gmail.com", label: "Parent", description: "Mrs. Akosua Mensah · follows John and a sibling at KATON School" },
  { email: "ama.boateng@ridgeview.edu.gh", label: "Student in school + Vacation", description: "Ama Boateng · switch between KATON School and Vacation Classes" },
  { email: "j.ankrah@ges.gov.gh", label: "Regional Officer (custom role)", description: "Read-only regional & district analytics" },
] as const;
