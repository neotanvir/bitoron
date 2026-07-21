/**
 * Demo customer roster. Shared by `src/lib/admin/mockData.ts` (which turns
 * these into `User` records) and by the review seed, so every review resolves
 * to a real customer in the admin panel.
 *
 * The first ten ids are referenced by the seeded orders, resellers, and
 * wallets — do not rename them.
 */
export interface ReviewerSeed {
  id: string;
  name: string;
  email: string;
  phone: string;
  /** Days before the fixed "now" that the account was created. */
  createdAgo: number;
  status?: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  verified?: boolean;
}

export const catalogReviewers: ReviewerSeed[] = [
  { id: "usr_tanvir", name: "Tanvir Ahmed", email: "tanvir@example.com", phone: "01711000001", createdAgo: 60 },
  { id: "usr_nusrat", name: "Nusrat Jahan", email: "nusrat@example.com", phone: "01711000002", createdAgo: 52 },
  { id: "usr_rafiq", name: "Rafiqul Islam", email: "rafiq@example.com", phone: "01711000003", createdAgo: 40 },
  { id: "usr_sadia", name: "Sadia Akter", email: "sadia@example.com", phone: "01711000004", createdAgo: 33 },
  { id: "usr_hasan", name: "Hasan Mahmud", email: "hasan@example.com", phone: "01711000005", createdAgo: 25, verified: false },
  { id: "usr_farhana", name: "Farhana Kabir", email: "farhana@example.com", phone: "01711000006", createdAgo: 18 },
  { id: "usr_imran", name: "Imran Hossain", email: "imran@example.com", phone: "01711000007", createdAgo: 12 },
  { id: "usr_priya", name: "Priya Das", email: "priya@example.com", phone: "01711000008", createdAgo: 7 },
  { id: "usr_jamal", name: "Jamal Uddin", email: "jamal@example.com", phone: "01711000009", createdAgo: 4, status: "SUSPENDED" },
  { id: "usr_mim", name: "Mim Chowdhury", email: "mim@example.com", phone: "01711000010", createdAgo: 1 },
  { id: "usr_arif", name: "Arif Rahman", email: "arif@example.com", phone: "01711000011", createdAgo: 88 },
  { id: "usr_shabnam", name: "Shabnam Yesmin", email: "shabnam@example.com", phone: "01711000012", createdAgo: 81 },
  { id: "usr_kamal", name: "Kamal Hossain", email: "kamal@example.com", phone: "01711000013", createdAgo: 76 },
  { id: "usr_ruma", name: "Ruma Begum", email: "ruma@example.com", phone: "01711000014", createdAgo: 71 },
  { id: "usr_shakib", name: "Shakib Al Amin", email: "shakib@example.com", phone: "01711000015", createdAgo: 66 },
  { id: "usr_tania", name: "Tania Sultana", email: "tania@example.com", phone: "01711000016", createdAgo: 58 },
  { id: "usr_masud", name: "Masud Parvez", email: "masud@example.com", phone: "01711000017", createdAgo: 49 },
  { id: "usr_lamia", name: "Lamia Haque", email: "lamia@example.com", phone: "01711000018", createdAgo: 45 },
  { id: "usr_shuvo", name: "Shuvo Barua", email: "shuvo@example.com", phone: "01711000019", createdAgo: 38 },
  { id: "usr_naznin", name: "Naznin Akhter", email: "naznin@example.com", phone: "01711000020", createdAgo: 31 },
  { id: "usr_rasel", name: "Rasel Mia", email: "rasel@example.com", phone: "01711000021", createdAgo: 29 },
  { id: "usr_jhumur", name: "Jhumur Rani", email: "jhumur@example.com", phone: "01711000022", createdAgo: 24 },
  { id: "usr_forhad", name: "Forhad Hossen", email: "forhad@example.com", phone: "01711000023", createdAgo: 21 },
  { id: "usr_sumaiya", name: "Sumaiya Islam", email: "sumaiya@example.com", phone: "01711000024", createdAgo: 17 },
  { id: "usr_nayeem", name: "Nayeem Khan", email: "nayeem@example.com", phone: "01711000025", createdAgo: 14 },
  { id: "usr_rima", name: "Rima Akter", email: "rima@example.com", phone: "01711000026", createdAgo: 11 },
  { id: "usr_polash", name: "Polash Chandra", email: "polash@example.com", phone: "01711000027", createdAgo: 9 },
  { id: "usr_afsana", name: "Afsana Mimi", email: "afsana@example.com", phone: "01711000028", createdAgo: 6 },
  { id: "usr_sabbir", name: "Sabbir Ahmed", email: "sabbir@example.com", phone: "01711000029", createdAgo: 3, verified: false },
  { id: "usr_konica", name: "Konica Roy", email: "konica@example.com", phone: "01711000030", createdAgo: 2 },
];

const nameById = new Map(catalogReviewers.map((reviewer) => [reviewer.id, reviewer.name]));

export function reviewerNameFor(userId: string): string {
  return nameById.get(userId) ?? "Bitoron Customer";
}
