import type { ChatRole } from "./chatbot.types.ts";

/*
 * Verified FAQ knowledge base for the blood donation chatbot.
 *
 * This is the single source of truth for "verified" answers: the matcher
 * (faq.matcher.ts) scores a user message against `questions` + `keywords`
 * and returns the `answer` when the score clears the configured threshold.
 * Keep answers plain, factual, and free of platform-specific inventions —
 * for anything medical or personal, the answer must steer the user to a
 * healthcare professional.
 *
 * Add a new entry by appending an object here; no other file needs changes.
 */

export type FaqCategory =
  | "eligibility"
  | "blood-groups"
  | "preparation"
  | "process"
  | "aftercare"
  | "frequency"
  | "requests"
  | "account"
  | "funding";

export interface FaqEntry {
  id: string;
  category: FaqCategory;
  /** Question phrasings users may type; the first one is the canonical/short form. */
  questions: string[];
  /** Cue words/phrases. Multi-word phrases match as substrings (weighted heavier). */
  keywords: string[];
  /** Verified answer returned on a strong match. */
  answer: string;
  /** When set, the entry only matches users signed in with one of these roles. */
  roles?: ChatRole[];
}

export const FAQ_ENTRIES: FaqEntry[] = [
  /* ---------------------------- Eligibility ---------------------------- */
  {
    id: "eligibility-basics",
    category: "eligibility",
    questions: [
      "Who can donate blood?",
      "Can I donate blood?",
      "Am I eligible to donate blood?",
      "What are the requirements to donate blood?",
      "What are the eligibility criteria for blood donation?",
    ],
    keywords: [
      "eligibility",
      "eligible",
      "requirements",
      "who can donate",
      "age",
      "minimum age",
      "weight",
      "minimum weight",
      "criteria",
    ],
    answer:
      "Basic donor requirements are generally: age 17 or older (16 with consent in many areas), weight of at least 50 kg (110 lb), and feeling healthy and well on the day of donation. The final decision is always made by the donation center's screening on the day — they check your pulse, blood pressure, temperature and haemoglobin, and review your health history. If you have a specific condition or medication question, please consult a healthcare professional.",
  },
  {
    id: "eligibility-medication",
    category: "eligibility",
    questions: [
      "Can I donate if I take medication?",
      "Can I donate with a medical condition?",
      "Can I donate blood if I am sick?",
      "Can I donate if I have high blood pressure or diabetes?",
    ],
    keywords: [
      "medication",
      "medications",
      "medicine",
      "prescription",
      "medical condition",
      "illness",
      "sick",
      "fever",
      "diabetes",
      "blood pressure",
    ],
    answer:
      "Many common conditions and medicines do not prevent donation, but some do — for example you should not donate while you have a fever or active infection, and certain medicines or treatments require a waiting period. This is a personal medical decision, so please consult your doctor or the donation center's screening staff, who can confirm your eligibility. The chatbot cannot assess individual cases.",
  },
  {
    id: "eligibility-travel-tattoo",
    category: "eligibility",
    questions: [
      "Can I donate after a tattoo or piercing?",
      "Does travel affect my eligibility?",
      "Can I donate after surgery or a transfusion?",
    ],
    keywords: [
      "tattoo",
      "piercing",
      "travel",
      "surgery",
      "transfusion",
      "recent",
      "waiting period",
    ],
    answer:
      "Recent tattoos, piercings, surgeries, certain travel, and some medical treatments can all mean a temporary waiting period before you can donate again. The exact period depends on the situation and local guidelines, so the safest step is to mention it during the donation center's screening — they will tell you when you are able to donate.",
  },

  /* ------------------------- Blood groups ------------------------------ */
  {
    id: "blood-compatibility",
    category: "blood-groups",
    questions: [
      "Which blood types can donate to which?",
      "What blood types are compatible?",
      "Who can receive my blood type?",
      "What is blood type compatibility?",
    ],
    keywords: [
      "compatible",
      "compatibility",
      "blood type",
      "blood group",
      "donate to",
      "receive my",
      "universal donor",
      "which type",
    ],
    answer:
      "For red blood cells: O can give to O, A, B and AB; A can give to A and AB; B can give to B and AB; AB can give only to AB. O negative is called the universal red cell donor because it can be given to anyone in an emergency, while AB positive is the universal red cell recipient. Note that plasma and platelet compatibility follows different rules — the collection team will match you correctly.",
  },
  {
    id: "blood-types-needed",
    category: "blood-groups",
    questions: [
      "Which blood type is most needed?",
      "What is the universal donor blood type?",
      "Why is O negative special?",
    ],
    keywords: [
      "most needed",
      "universal donor",
      "o negative",
      "rare type",
      "shortage",
      "which type needed",
    ],
    answer:
      "O negative is often the most requested type because it can be given to patients of any blood type in emergencies, when there is no time to type the blood. Every blood type is needed though — patients often need blood of their own type. You can check current needs on the Find Donors page of this site.",
  },

  /* --------------------------- Preparation ----------------------------- */
  {
    id: "prepare-before",
    category: "preparation",
    questions: [
      "How should I prepare before donating blood?",
      "How should I prepare?",
      "What should I do before my donation?",
      "How do I get ready to donate?",
    ],
    keywords: [
      "prepare",
      "preparation",
      "before donating",
      "get ready",
      "what to do before",
      "loose sleeves",
      "what to bring",
      "sleep",
    ],
    answer:
      "To prepare: drink plenty of water in the hours before, eat a normal (not heavy or fatty) meal, get a good night's sleep, and avoid alcohol for 24 hours beforehand. Wear comfortable clothing with sleeves that roll up easily, and bring a photo ID. Plan for a relaxed appointment — the whole visit usually takes under an hour.",
  },
  {
    id: "prepare-food",
    category: "preparation",
    questions: [
      "What should I eat before donating blood?",
      "Can I eat before donating?",
      "Should I drink water before donating?",
      "Do I need to fast before donating?",
    ],
    keywords: [
      "eat",
      "food",
      "meal",
      "drink water",
      "hydrate",
      "fasting",
      "caffeine",
      "alcohol",
      "snack",
    ],
    answer:
      "You do not need to fast — eat a normal meal about 2–3 hours before your appointment and avoid fatty or fried foods that day (they can affect test results). Drink extra water beforehand so you are well hydrated, and skip alcohol for 24 hours. A light snack afterwards is also a good idea.",
  },

  /* ----------------------------- Process ------------------------------- */
  {
    id: "donation-process",
    category: "process",
    questions: [
      "What happens during blood donation?",
      "What happens during donation?",
      "How long does blood donation take?",
      "What is the blood donation process like?",
    ],
    keywords: [
      "process",
      "how long",
      "duration",
      "steps",
      "registration",
      "screening",
      "needle",
      "how many minutes",
      "one pint",
      "during donation",
    ],
    answer:
      "The visit has a few simple steps: registration, a short health questionnaire and screening (pulse, blood pressure, temperature, haemoglobin), then the actual draw — about 8–10 minutes, removing roughly one pint (about 450 ml) of blood — followed by 10–15 minutes of rest with a snack and drink. From arrival to leaving, most visits take about 30–60 minutes in total.",
  },
  {
    id: "donation-pain-safety",
    category: "process",
    questions: [
      "Does donating blood hurt?",
      "Does it hurt?",
      "Is blood donation safe?",
      "Is it safe?",
      "Are the needles sterile?",
      "I am scared of needles — is donation okay?",
    ],
    keywords: [
      "hurt",
      "pain",
      "safe",
      "safety",
      "sterile",
      "infection",
      "risk",
      "scared",
      "nervous",
      "afraid",
    ],
    answer:
      "Most people feel only a brief pinch when the needle goes in, and the draw itself is usually painless. Donation is very safe: trained staff use new, sterile, single-use equipment for every donor, so there is no risk of infection from donating. Feeling a little light-headed afterwards is possible — that is why you rest for 10–15 minutes before leaving. Tell the staff if you ever feel dizzy; they are used to it.",
  },

  /* ---------------------------- Aftercare ------------------------------ */
  {
    id: "aftercare",
    category: "aftercare",
    questions: [
      "How do I take care of myself after donating blood?",
      "What aftercare is needed after donating?",
      "What should I do after giving blood?",
      "How do I care for myself after donating?",
      "How do I care for myself after?",
    ],
    keywords: [
      "aftercare",
      "after donating",
      "after giving",
      "bandage",
      "heavy lifting",
      "exercise",
      "recover",
      "care for myself",
      "rest after",
    ],
    answer:
      "After donating: keep the bandage on and rest for 10–15 minutes before leaving, drink plenty of fluids, and eat a normal meal or snack. For the rest of the day, avoid heavy lifting and strenuous exercise, and skip alcohol. If the spot bleeds, apply firm pressure for a few minutes. Most people feel back to normal very quickly — contact the donation center if you feel unwell or the site keeps bleeding.",
  },
  {
    id: "aftercare-side-effects",
    category: "aftercare",
    questions: [
      "What side effects can happen after donating?",
      "What side effects can I have after giving blood?",
      "Why do I feel dizzy after donating?",
      "Is it normal to have a bruise after donating?",
    ],
    keywords: [
      "side effect",
      "dizziness",
      "dizzy",
      "bruise",
      "swelling",
      "fainting",
      "tired",
      "lightheaded",
    ],
    answer:
      "Mild effects like a small bruise, slight dizziness, or tiredness can happen and usually pass quickly — resting, drinking fluids, and having a snack helps. Raise your feet and tell the staff immediately if you feel faint while at the center. If you feel unwell at home, or a bruise or bleeding continues, contact the donation center or a healthcare professional.",
  },

  /* --------------------------- Frequency ------------------------------- */
  {
    id: "donation-frequency",
    category: "frequency",
    questions: [
      "How often can I donate blood?",
      "How many times a year can I donate?",
      "When can I donate again?",
      "What is the waiting period between donations?",
    ],
    keywords: [
      "how often",
      "frequency",
      "again",
      "how long between",
      "waiting period",
      "56 days",
      "8 weeks",
      "how many times",
      "next donation",
    ],
    answer:
      "For whole blood, the usual waiting period is 56 days (8 weeks) between donations. Plasma can generally be given every 28 days, and platelets (by apheresis) as often as every 7 days with limits per year. Your donor card or the collection staff will tell you exactly when you are next eligible.",
  },

  /* --------------------- Donation requests & status -------------------- */
  {
    id: "create-request",
    category: "requests",
    questions: [
      "How do I create a blood donation request?",
      "How do I create a request?",
      "How can I request blood for someone?",
      "Where do I post a blood request?",
    ],
    keywords: [
      "create request",
      "post request",
      "request blood",
      "need blood",
      "recipient",
      "new request",
      "submit request",
    ],
    answer:
      "Sign in to your account, open Donation Requests from the menu, and choose Create Request. Fill in the recipient details (name, blood group, location, dates and message) and submit — the request appears on the public list with the default status \"pending\" until a donor confirms. Volunteers and admins manage requests directly from the dashboard.",
  },
  {
    id: "request-status",
    category: "requests",
    questions: [
      "How do I check my donation request status?",
      "What do the request statuses mean?",
      "Where can I see my requests?",
      "What does pending or inprogress mean?",
    ],
    keywords: [
      "request status",
      "my requests",
      "status",
      "pending",
      "inprogress",
      "in progress",
      "done",
      "canceled",
      "cancelled",
      "statuses mean",
    ],
    answer:
      "Open Dashboard → My Donation Requests to see your own requests and their statuses: \"pending\" means it is open on the public list, \"inprogress\" means a donor has confirmed they will donate, \"done\" means the donation was completed, and \"canceled\" means it was called off. Volunteers and admins can see and filter everyone's requests from the dashboard.",
  },
  {
    id: "confirm-donation",
    category: "requests",
    questions: [
      "How do I confirm I will donate?",
      "How does a donor confirm a request?",
      "What happens when I confirm a request?",
      "How do I accept a blood request?",
    ],
    keywords: [
      "confirm",
      "confirmed",
      "become the donor",
      "accept request",
      "donate to this request",
      "volunteer as donor",
    ],
    answer:
      "The public Donation Requests list shows requests with status \"pending\". Sign in, open the request you can help with, and confirm it — your name and email are saved as the donor and the status moves to \"inprogress\". You can then coordinate the donation with the recipient, and a volunteer or admin marks it \"done\" afterwards.",
  },
  {
    id: "volunteer-status-update",
    category: "requests",
    roles: ["volunteer", "admin"],
    questions: [
      "How do I update a request status?",
      "How do I mark a request as done or canceled?",
      "How do volunteers manage request statuses?",
      "How do I filter donation requests?",
    ],
    keywords: [
      "update status",
      "mark as done",
      "cancel request",
      "change status",
      "manage requests",
      "filter requests",
      "status filter",
    ],
    answer:
      "From Dashboard → All Blood Donation Requests you can filter the list (status, blood group, district) and update any request's status — confirm a pending request to move it to \"inprogress\", then mark it \"done\" when the donation happened, or \"canceled\" if it is no longer needed. Volunteers can view and update statuses but cannot create, edit, or delete requests; admins can do all of that plus manage users.",
  },

  {
    id: "admin-user-management",
    category: "account",
    roles: ["admin"],
    questions: [
      "How do I manage users?",
      "How do I block or unblock a user?",
      "How do I change a user's role?",
      "Where is user management?",
    ],
    keywords: [
      "manage users",
      "block user",
      "unblock",
      "user role",
      "users page",
      "change role",
      "user management",
    ],
    answer:
      "Admins can manage every account from Dashboard → Users: search the user list, update a user's status (for example block or unblock an account) and assign roles — donor, volunteer or admin. Review changes carefully, since the role decides what that user can do on the site. Other users' private details stay private: only share what they have made public.",
  },
  {
    id: "admin-dashboard",
    category: "account",
    roles: ["admin"],
    questions: [
      "Where can I see platform statistics?",
      "How does the admin dashboard work?",
      "How do I review donation requests as an admin?",
    ],
    keywords: [
      "platform statistics",
      "admin dashboard",
      "statistics",
      "overview",
      "summary",
    ],
    answer:
      "The admin dashboard shows an overview of platform activity — recent donation requests, user counts and funding highlights. From there you can open All Blood Donation Requests to filter, update or cancel any request, and Users to manage accounts. The Funding page covers contributions and payments.",
  },

  /* ------------------------ Account & dashboard ------------------------ */
  {
    id: "account-profile",
    category: "account",
    questions: [
      "How do I update my profile?",
      "How do I change my blood group or location?",
      "Where can I edit my account details?",
      "How do I update my donor information?",
    ],
    keywords: [
      "profile",
      "update profile",
      "edit account",
      "blood group",
      "district",
      "upazila",
      "change name",
      "account details",
    ],
    answer:
      "Go to Dashboard → Profile to update your name, blood group, district and upazila — this information is what donor search and request matching use, so keeping it current helps people find you. Your email address stays the same (it is read-only).",
  },
  {
    id: "account-register",
    category: "account",
    questions: [
      "How do I register or log in?",
      "How do I create an account?",
      "How do I sign in?",
      "How do I sign up for an account?",
      "I forgot my password — what do I do?",
    ],
    keywords: [
      "register",
      "sign up",
      "log in",
      "login",
      "create account",
      "password",
      "forgot password",
      "sign in",
    ],
    answer:
      "Use the Register page to create an account (name, email, password, blood group and location), then sign in from the Login page with your email and password. Once signed in you get your dashboard, where you can manage your profile and — as a donor — create and track donation requests. If you cannot access your account, use the password reset option on the login page.",
  },
  {
    id: "find-donor",
    category: "account",
    questions: [
      "How do I find a blood donor?",
      "How does donor search work?",
      "How do I search donors by blood group?",
    ],
    keywords: [
      "find donor",
      "search donor",
      "donor list",
      "filter donors",
      "search by",
      "donor search",
      "find donors",
    ],
    answer:
      "Open the Find Donors page and filter by blood group, district and upazila — the list shows matching donors with their contact details so you can reach them directly. Keeping your own profile's blood group and location updated makes you easier to find when someone needs blood.",
  },

  /* -------------------------- Funding & payment ------------------------ */
  {
    id: "funding-payment",
    category: "funding",
    questions: [
      "How can I support the funding page?",
      "How do payments work?",
      "Is payment on this site safe?",
      "How do I make a donation payment?",
    ],
    keywords: [
      "funding",
      "payment",
      "pay",
      "donate money",
      "secure payment",
      "card details",
      "checkout",
      "contribute",
    ],
    answer:
      "Open the Funding page, choose an amount and complete the payment through the secure payment gateway — the payment is processed there, and the site never sees or stores your card details. This chatbot will never ask for your card number, PIN or password: never share that information in chat. For payment issues, check the Funding page or contact support.",
  },
];
