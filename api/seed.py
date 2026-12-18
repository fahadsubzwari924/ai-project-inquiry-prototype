"""seed v1: 10 anonymized inquiries and 12 past projects.

Copied into every new workspace and restored by Reset. No real companies or people.
"""

import csv
import io

from sqlalchemy import delete
from sqlalchemy.orm import Session

from models import Brief, BriefImport, Project, Question, Run

SEED_VERSION = "seed v1"


def _q(text: str, reason: str) -> dict:
    return {"text": text, "reason": reason}


def _tc(tool: str, arg: str, result: str) -> dict:
    return {"tool": tool, "input": arg, "result": result}


def _req(text: str, *covered_by: str) -> dict:
    return {"text": text, "covered_by": list(covered_by)}


def _m(project_id: str, why: str) -> dict:
    return {"project_id": project_id, "why": why}


PROJECTS = [
    {
        "id": "PRJ-007",
        "title": "Customer self-service portal for a B2B SaaS (plan and invoice pages)",
        "client_type": "B2B SaaS company",
        "finished_on": "2025-03-14",
        "summary": "Built a self-service portal where business customers change their plan, update payment details and download invoices. Plan changes took effect at the next billing date, with a preview of the new price.",
        "capabilities": ["self-service portal", "plan changes", "invoices", "customer accounts"],
        "integrations": ["Stripe", "Postmark"],
        "lesson": "Show the new price before the customer confirms a plan change.",
    },
    {
        "id": "PRJ-009",
        "title": "Practitioner booking platform connected to Calendly",
        "client_type": "Network of independent practitioners",
        "finished_on": "2025-09-30",
        "summary": "Built a booking platform where clients book sessions with independent practitioners. Bookings and cancellations sync with each practitioner's Calendly, and reminders go out by email.",
        "capabilities": ["online booking", "cancellations", "reminders", "calendar sync"],
        "integrations": ["Calendly", "SendGrid"],
        "lesson": "Decide early which system wins when two calendars disagree.",
    },
    {
        "id": "PRJ-011",
        "title": "Order sync between an online shop and an ERP",
        "client_type": "Home goods online shop",
        "finished_on": "2024-11-20",
        "summary": "Synced orders, stock and shipping status between a Shopify shop and the company's ERP. Failed syncs were retried and listed for the team.",
        "capabilities": ["order sync", "stock sync", "retries", "ERP integration"],
        "integrations": ["Shopify", "ERP REST API"],
        "lesson": "Log every sync with its source ID so you can replay it.",
    },
    {
        "id": "PRJ-014",
        "title": "Subscription billing rework: plan changes, proration and failed-payment retries",
        "client_type": "Online learning subscription service",
        "finished_on": "2025-06-30",
        "summary": "Reworked billing for a subscription service: upgrades, downgrades and pauses with proration. Failed card payments were retried on a schedule, and members got reminder emails before access ended.",
        "capabilities": ["subscription billing", "plan changes", "proration", "failed payment retries", "dunning emails"],
        "integrations": ["Stripe Billing", "Postmark"],
        "lesson": "Test plan changes on the last day of a billing period.",
    },
    {
        "id": "PRJ-018",
        "title": "React Native habit-tracking app with reminders",
        "client_type": "Health start-up",
        "finished_on": "2024-05-10",
        "summary": "Shipped a React Native app for iOS and Android where users track daily habits and get push reminders. Accounts sync across devices.",
        "capabilities": ["mobile app", "React Native", "push notifications", "user accounts"],
        "integrations": ["Firebase Cloud Messaging"],
        "lesson": "Ask for notification permission after the first habit is saved, not at launch.",
    },
    {
        "id": "PRJ-022",
        "title": "Monthly invoice sync to an accounting system",
        "client_type": "Marketing agency",
        "finished_on": "2025-01-31",
        "summary": "Sent each month's invoices and payments from the billing system to the finance team's accounting software. Mismatches were flagged in a weekly report.",
        "capabilities": ["invoice sync", "accounting integration", "monthly invoices", "reconciliation"],
        "integrations": ["Xero", "Stripe"],
        "lesson": "Agree on invoice numbering with finance before the first sync.",
    },
    {
        "id": "PRJ-025",
        "title": "Marketing site relaunch on a headless CMS",
        "client_type": "Regional food producer",
        "finished_on": "2024-08-15",
        "summary": "Relaunched a company website on a headless CMS so the team can edit pages and products without a developer. Moved content over from WordPress and kept old links working.",
        "capabilities": ["website", "headless CMS", "content migration", "product pages"],
        "integrations": ["Contentful", "WordPress"],
        "lesson": "Map old URLs before launch so search traffic isn't lost.",
    },
    {
        "id": "PRJ-027",
        "title": "Support chatbot that answers from the help centre and hands off to the team",
        "client_type": "Consumer electronics online shop",
        "finished_on": "2025-10-31",
        "summary": "Built a support chatbot that answers order and return questions from the help centre and order data. When it can't help, it hands the chat to the support team with a summary.",
        "capabilities": ["chatbot", "customer support", "order status", "human handoff"],
        "integrations": ["Zendesk", "Shopify", "OpenAI API"],
        "lesson": "Show the customer when a person takes over the chat.",
    },
    {
        "id": "PRJ-031",
        "title": "Two-way calendar sync for a clinic group (Google Calendar)",
        "client_type": "Dental clinic group",
        "finished_on": "2025-05-20",
        "summary": "Built a two-way sync between a clinic group's booking system and each dentist's Google Calendar. Bookings block calendar time, and blocked time can't be booked by patients.",
        "capabilities": ["calendar sync", "two-way sync", "booking", "clinics"],
        "integrations": ["Google Calendar API", "Booking system API"],
        "lesson": "Use webhooks plus a nightly full check; webhooks alone miss changes.",
    },
    {
        "id": "PRJ-033",
        "title": "Inventory sync across two marketplaces and a warehouse system",
        "client_type": "Home and garden retailer",
        "finished_on": "2025-11-28",
        "summary": "Synced stock levels every five minutes between a warehouse system and two online marketplaces. It stopped overselling in peak weeks.",
        "capabilities": ["inventory sync", "marketplaces", "stock levels", "warehouse integration"],
        "integrations": ["Amazon Seller API", "eBay API", "Warehouse system API"],
        "lesson": "Keep a safety buffer per channel for fast-selling items.",
    },
    {
        "id": "PRJ-036",
        "title": "Subscription metrics dashboard (MRR, churn, cohorts)",
        "client_type": "B2B software company",
        "finished_on": "2025-02-28",
        "summary": "Built a dashboard that shows MRR, churn and cohort retention, updated each night from billing data. Finance and the founders use it in their monthly review.",
        "capabilities": ["dashboard", "subscription metrics", "MRR", "churn", "cohorts"],
        "integrations": ["Stripe", "PostgreSQL"],
        "lesson": "Write down how churn is counted before building the chart.",
    },
    {
        "id": "PRJ-042",
        "title": "Document upload and data extraction for an insurance intake team",
        "client_type": "Insurance agency",
        "finished_on": "2026-04-30",
        "summary": "Built an upload screen where the intake team drops policy PDFs and scans. Key fields are extracted with an AI model and shown next to the document for checking before saving.",
        "capabilities": ["document upload", "data extraction", "OCR", "review screen"],
        "integrations": ["Anthropic API", "Broker system API"],
        "lesson": "Always show the extracted value next to the source page.",
    },
]


INQ_2041_TEXT = (
    "We run a subscription app for language courses with about 4,000 paying members. "
    "We need billing connected so members can upgrade, downgrade or pause their plan. "
    "Failed payments should be retried and the member should get an email. "
    "Our finance team needs monthly invoices in the accounting tool. "
    "We'd like this live by March 2027."
)
INQ_2044_TEXT = (
    "We run an online shop for outdoor gear and get about 300 emails a week asking where an order is "
    "or how to return something. We'd like a chatbot on the site that answers these questions from our "
    "order data and help pages, and hands the conversation to our team when it can't help. "
    "It should work in German and English."
)
INQ_2060_TEXT = (
    "We organise trade fairs and concerts with up to 8,000 guests. Today our staff check paper lists at "
    "the door, which makes long queues. We want a ticket check-in app for staff phones that scans QR codes, "
    "shows if a ticket is valid or already used, and keeps working when the venue's network is weak. "
    "We need it for our spring events."
)
UPDATED_2041_TEXT = INQ_2041_TEXT + " We also need SEPA direct debit for members in Germany."


BRIEFS = [
    {
        "id": "INQ-2041",
        "received_at": "2026-12-08",
        "imports": [("CSV", "2026-12-08", "new"), ("REST API", "2026-12-16", "unchanged")],
        "client_type": "Language-learning subscription app, Germany",
        "title": "Billing integration for plan changes and failed payments",
        "budget": "EUR 15,000 to 20,000",
        "run_status": "Analysed",
        "run_status_at": "2026-12-16",
        "decision": "Open",
        "text": INQ_2041_TEXT,
        "questions": [],  # from the analysis
        "sample": {
            "requirements": [
                _req("Members can upgrade, downgrade or pause their plan", "PRJ-014", "PRJ-007"),
                _req("Failed payments are retried and the member gets an email", "PRJ-014"),
                _req("Finance gets monthly invoices in the accounting tool", "PRJ-022"),
                _req("Live by March 2027"),
            ],
            "matches": [
                _m("PRJ-014", "Handled plan upgrades and downgrades with proration, and retried failed card payments with reminder emails."),
                _m("PRJ-022", "Sent each month's invoices to the finance team's accounting system."),
                _m("PRJ-007", "Let customers change their own plan and download invoices."),
            ],
            "no_match_note": "",
            "dropped_ids": [],
            "questions": [
                _q("Which payment provider do you use today?", "The brief doesn't name a payment provider."),
                _q("Which accounting tool does your finance team use?", "The brief says 'the accounting tool' without naming it."),
                _q("When a member pauses, do they keep their price when they come back?", "The brief doesn't describe pause rules."),
            ],
            "tool_calls": [
                _tc("search_project_library", "subscription plan changes failed payments", "4 results"),
                _tc("get_engagement", "PRJ-014", "found"),
                _tc("search_project_library", "monthly invoices accounting sync", "2 results"),
                _tc("get_engagement", "PRJ-022", "found"),
                _tc("get_engagement", "PRJ-007", "found"),
            ],
        },
    },
    {
        "id": "INQ-2042",
        "received_at": "2026-12-09",
        "imports": [("REST API", "2026-12-09", "new")],
        "client_type": "Physiotherapy practice group, 6 locations",
        "title": "Two-way booking sync between our practice software and Google Calendar",
        "budget": "EUR 8,000",
        "run_status": "Analysed",
        "run_status_at": "2026-12-09",
        "decision": "Open",
        "text": (
            "We're a physiotherapy group with six locations and 22 therapists. Patients book in our practice "
            "software, but therapists plan their week in Google Calendar, so double bookings happen every week. "
            "We need a two-way sync: a booking in the practice software blocks the therapist's calendar, and a "
            "blocked slot in Google Calendar can't be booked by patients. Changes and cancellations must sync "
            "within a minute. We'd like to start in January."
        ),
        "sample": {
            "requirements": [
                _req("A booking in the practice software blocks the therapist's Google Calendar", "PRJ-031"),
                _req("Blocked calendar slots can't be booked by patients", "PRJ-031", "PRJ-009"),
                _req("Changes and cancellations sync within a minute", "PRJ-031"),
            ],
            "matches": [
                _m("PRJ-031", "Built a two-way Google Calendar sync for a clinic group, so bookings and blocked time stayed in step."),
                _m("PRJ-009", "Connected a booking platform to each practitioner's calendar tool and handled cancellations."),
                _m("PRJ-0999", "Synced therapist rotas with a practice management system."),
            ],
            "no_match_note": "",
            "dropped_ids": [],
            "questions": [
                _q("Which practice software do you use, and does it have an API?", "The brief doesn't name the practice software."),
                _q("Does each of the 22 therapists use their own Google account?", "The brief doesn't say how the calendars are set up."),
            ],
            "tool_calls": [
                _tc("search_project_library", "two-way calendar sync booking", "3 results"),
                _tc("get_engagement", "PRJ-031", "found"),
                _tc("get_engagement", "PRJ-009", "found"),
                _tc("get_engagement", "PRJ-0999", "not found"),
            ],
        },
    },
    {
        "id": "INQ-2043",
        "received_at": "2026-12-10",
        "imports": [("CSV", "2026-12-10", "new")],
        "client_type": "Furniture retailer, Austria",
        "title": "AR app to place furniture in your room",
        "budget": "EUR 40,000",
        "run_status": "No match",
        "run_status_at": "2026-12-10",
        "decision": "Open",
        "text": (
            "We sell furniture online and in four stores in Austria. We want an app where customers point their "
            "phone at their room and see our sofas and tables at real size before they buy. The 3D models should "
            "come from our product catalogue, and customers should be able to save a room and share it. "
            "We need iOS and Android. Our budget is about EUR 40,000."
        ),
        "sample": {
            "requirements": [
                _req("Customers see furniture in their room at real size (AR)"),
                _req("3D models come from the product catalogue"),
                _req("Customers can save a room and share it"),
                _req("Apps for iOS and Android"),
            ],
            "matches": [],
            "no_match_note": "Closest was PRJ-018, but it had no AR or 3D work.",
            "dropped_ids": [],
            "questions": [
                _q("Do you already have 3D models of your products, and in which format?", "The brief says models come from the catalogue but not whether they exist yet."),
                _q("Which phones must the app support at launch?", "AR needs recent devices, and the brief doesn't set a minimum."),
            ],
            "tool_calls": [
                _tc("search_project_library", "augmented reality furniture 3D", "0 results"),
                _tc("search_project_library", "mobile app iOS Android", "1 result"),
                _tc("get_engagement", "PRJ-018", "found"),
            ],
        },
    },
    {
        "id": "INQ-2044",
        "received_at": "2026-12-11",
        "imports": [("CSV", "2026-12-11", "new")],
        "client_type": "Outdoor gear online shop",
        "title": "Support chatbot that answers order questions",
        "budget": "EUR 6,000",
        "run_status": "Timed out",
        "run_status_at": "2026-12-11",
        "decision": "Open",
        "text": INQ_2044_TEXT,
        "start_questions": [
            {"text": "Which shop system do you use (for example WooCommerce)?", "reason": "The brief doesn't name the shop system.", "origin": "edited"},
        ],
        "sample": {
            "requirements": [
                _req("Answer order status and return questions", "PRJ-027"),
                _req("Use order data and help pages", "PRJ-027"),
                _req("Hand the conversation to the team when it can't help", "PRJ-027"),
                _req("Works in German and English"),
            ],
            "matches": [
                _m("PRJ-027", "Built a support chatbot that answered from the help centre and order data, and handed off to the team when it couldn't help."),
            ],
            "no_match_note": "",
            "dropped_ids": [],
            "questions": [
                _q("Which help desk does your team use for hand-offs?", "The brief says the chat goes to your team but not where."),
            ],
            "tool_calls": [
                _tc("search_project_library", "support chatbot order questions handoff", "2 results"),
                _tc("get_engagement", "PRJ-027", "found"),
                _tc("search_project_library", "German English multilingual chatbot", "0 results"),
            ],
        },
    },
    {
        "id": "INQ-2045",
        "received_at": "2026-12-12",
        "imports": [("REST API", "2026-12-12", "new")],
        "client_type": "Wholesale distributor",
        "title": "Multi-warehouse inventory sync between our ERP, two marketplaces and a wholesale B2B portal",
        "budget": "EUR 25,000",
        "run_status": "Analysed",
        "run_status_at": "2026-12-12",
        "decision": "Open",
        "text": (
            "We distribute garden and home products from three warehouses. Stock lives in our ERP, and we sell "
            "on two marketplaces and our own B2B portal for retailers. Stock levels are updated by hand twice a "
            "day, so we oversell during busy weeks. We need stock to sync across all channels every few minutes, "
            "with reserved stock for B2B orders. Our ERP has a REST API."
        ),
        "sample": {
            "requirements": [
                _req("Stock syncs across the ERP, two marketplaces and the B2B portal", "PRJ-033"),
                _req("Updates every few minutes", "PRJ-033"),
                _req("Reserved stock for B2B orders"),
                _req("Three warehouses in one stock view"),
            ],
            "matches": [
                _m("PRJ-033", "Kept stock in step across two marketplaces and a warehouse system every five minutes, which is close to this ERP and marketplace setup."),
            ],
            "no_match_note": "",
            "dropped_ids": [],
            "questions": [
                _q("Which two marketplaces do you sell on?", "The brief says two marketplaces without naming them."),
                _q("How should reserved B2B stock be set: a fixed number or a share per product?", "The brief mentions reserved stock but not the rule."),
            ],
            "tool_calls": [
                _tc("search_project_library", "inventory sync marketplaces ERP", "2 results"),
                _tc("get_engagement", "PRJ-033", "found"),
                _tc("get_engagement", "PRJ-011", "found"),
            ],
        },
    },
    {
        "id": "INQ-2046",
        "received_at": "2026-12-13",
        "imports": [("CSV", "2026-12-13", "new")],
        "client_type": "Insurance broker",
        "title": "Upload and read policy documents for our intake team",
        "budget": "",
        "run_status": "Analysed",
        "run_status_at": "2026-12-13",
        "decision": "Open",
        "text": (
            "Our intake team receives policy documents as PDFs and scans from customers and other brokers. "
            "They type the key data into our broker system by hand: policy number, insurer, start date, premium "
            "and the insured person. We want staff to upload a document, check the extracted data next to the "
            "original, fix what's wrong and save it to our system. We get about 150 documents a week."
        ),
        "sample": {
            "requirements": [
                _req("Staff upload PDFs and scans", "PRJ-042"),
                _req("Extract policy number, insurer, start date, premium and insured person", "PRJ-042"),
                _req("Staff check and fix the data next to the original", "PRJ-042"),
                _req("Save the data to the broker system"),
            ],
            "matches": [
                _m("PRJ-042", "Built document upload and data extraction for an insurance intake team, with a check screen before saving."),
            ],
            "no_match_note": "",
            "dropped_ids": [],
            "questions": [
                _q("What budget range do you have in mind?", "The brief doesn't state a budget."),
                _q("Which broker system do you use, and can it take data through an API?", "The brief doesn't name the system the data goes into."),
            ],
            "tool_calls": [
                _tc("search_project_library", "document upload data extraction insurance", "1 result"),
                _tc("get_engagement", "PRJ-042", "found"),
            ],
        },
    },
    {
        "id": "INQ-2047",
        "received_at": "2026-12-14",
        "imports": [("CSV", "2026-12-14", "new")],
        "client_type": "Fitness studio chain",
        "title": "Member app with class booking",
        "budget": "EUR 30,000",
        "run_status": "Analysed",
        "run_status_at": "2026-12-14",
        "decision": "Follow up",
        "text": (
            "We have nine fitness studios and want a member app. Members should book and cancel classes, join a "
            "waitlist, and see their membership and payments. Trainers need to see who's booked. We use the "
            "booking page from our membership software today and want to keep that software as the source of "
            "truth. The app should be on iOS and Android and live before summer 2027."
        ),
        "sample": {
            "requirements": [
                _req("Members book and cancel classes and join a waitlist", "PRJ-009"),
                _req("Members see their membership and payments"),
                _req("Trainers see who's booked", "PRJ-009"),
                _req("Apps for iOS and Android", "PRJ-018"),
            ],
            "matches": [
                _m("PRJ-009", "Built a booking platform with cancellations and a calendar connection for practitioners."),
                _m("PRJ-018", "Shipped a React Native app with accounts and reminders on iOS and Android."),
            ],
            "no_match_note": "",
            "dropped_ids": [],
            "questions": [
                _q("Which membership software do you use, and does it have an API?", "The brief says it stays the source of truth but doesn't name it."),
                _q("Should members pay for classes in the app?", "The brief mentions payments but not whether they happen in the app."),
            ],
            "tool_calls": [
                _tc("search_project_library", "class booking member app", "3 results"),
                _tc("get_engagement", "PRJ-009", "found"),
                _tc("get_engagement", "PRJ-018", "found"),
            ],
        },
    },
    {
        "id": "INQ-2048",
        "received_at": "2026-12-15",
        "imports": [("REST API", "2026-12-15", "new")],
        "client_type": "Crypto trading start-up",
        "title": "Trading bot dashboard",
        "budget": "EUR 3,000",
        "run_status": "No match",
        "run_status_at": "2026-12-15",
        "decision": "Passed",
        "text": (
            "We're a small team building an automated crypto trading bot. We need a dashboard that shows open "
            "positions, profit and loss per strategy, and lets us start and stop bots. Data comes from three "
            "exchanges. We need it in four weeks and our budget is EUR 3,000."
        ),
        "sample": {
            "requirements": [
                _req("Dashboard with open positions and profit and loss per strategy"),
                _req("Start and stop bots from the dashboard"),
                _req("Data from three exchanges"),
                _req("Live in four weeks"),
            ],
            "matches": [],
            "no_match_note": "Closest was PRJ-036, but it reported subscription metrics, not trading data.",
            "dropped_ids": [],
            "questions": [
                _q("Which exchanges do you trade on?", "The brief says three exchanges without naming them."),
            ],
            "tool_calls": [
                _tc("search_project_library", "crypto trading dashboard exchanges", "0 results"),
                _tc("search_project_library", "dashboard positions profit", "1 result"),
                _tc("get_engagement", "PRJ-036", "found"),
            ],
        },
    },
    {
        "id": "INQ-2049",
        "received_at": "2026-12-16",
        "imports": [("CSV", "2026-12-16", "new")],
        "client_type": "B2B software company",
        "title": "Subscription metrics dashboard for MRR and churn",
        "budget": "EUR 12,000",
        "run_status": "Analysed",
        "run_status_at": "2026-12-16",
        "decision": "Open",
        "text": (
            "We sell B2B software on monthly and yearly plans, billed through our payment provider. Our founders "
            "track MRR and churn in a spreadsheet that takes a day to update each month. We want a dashboard with "
            "MRR, churn, expansion revenue and cohorts by signup month, updated daily from billing data. "
            "Finance and sales should both be able to see it."
        ),
        "sample": {
            "requirements": [
                _req("Dashboard with MRR, churn, expansion revenue and cohorts", "PRJ-036"),
                _req("Updated daily from billing data", "PRJ-036", "PRJ-014"),
                _req("Finance and sales can both see it"),
            ],
            "matches": [
                _m("PRJ-036", "Built a subscription metrics dashboard with MRR, churn and cohort views, updated from billing data."),
                _m("PRJ-014", "Worked with plan changes and proration in billing data, which is where expansion revenue comes from."),
            ],
            "no_match_note": "",
            "dropped_ids": [],
            "questions": [
                _q("Which payment provider do you bill through?", "The brief says 'our payment provider' without naming it."),
                _q("Should sales see revenue per customer, or only totals?", "The brief doesn't say what each team can see."),
            ],
            "tool_calls": [
                _tc("search_project_library", "subscription metrics MRR churn dashboard", "2 results"),
                _tc("get_engagement", "PRJ-036", "found"),
                _tc("get_engagement", "PRJ-014", "found"),
            ],
        },
    },
    {
        "id": "INQ-2050",
        "received_at": "2026-12-17",
        "imports": [("REST API", "2026-12-17", "new")],
        "client_type": "Regional bakery chain",
        "title": "Online pre-order site for shop pickup",
        "budget": "EUR 9,000",
        "run_status": "Not analysed",
        "run_status_at": None,
        "decision": "Open",
        "text": (
            "We're a bakery chain with 14 shops in one region. Customers often call to reserve cakes and bread "
            "for the weekend. We'd like a website where they choose products, pick a shop and a pickup time, and "
            "pay online or in the shop. Each shop needs a daily list of orders to prepare. Our current website "
            "runs on WordPress."
        ),
        "sample": {
            "requirements": [
                _req("Customers choose products, a shop and a pickup time"),
                _req("Pay online or in the shop"),
                _req("Each shop gets a daily list of orders"),
                _req("Works with the current WordPress website", "PRJ-025"),
            ],
            "matches": [
                _m("PRJ-025", "Relaunched a website on a headless CMS and moved content from WordPress, which could carry the product pages for pre-orders."),
            ],
            "no_match_note": "",
            "dropped_ids": [],
            "questions": [
                _q("Which payment provider should take the online payments?", "The brief mentions paying online but no provider."),
                _q("How far ahead can customers order, and is there a daily cut-off time?", "The brief doesn't set order limits for the shops."),
            ],
            "tool_calls": [
                _tc("search_project_library", "online pre-order pickup shop", "0 results"),
                _tc("search_project_library", "website CMS relaunch", "1 result"),
                _tc("get_engagement", "PRJ-025", "found"),
            ],
        },
    },
]


SEED_BRIEF_TEXT = {b["id"]: b["text"] for b in BRIEFS}


def finalize_sample(sample: dict, project_ids: set[str]) -> dict:
    """Apply the match rules to a stored sample: keep at most 3 matches whose project exists and
    was fetched with get_engagement; list the rest as dropped."""
    fetched = {tc["input"] for tc in sample["tool_calls"] if tc["tool"] == "get_engagement"}
    kept, dropped = [], list(sample.get("dropped_ids", []))
    for m in sample["matches"]:
        if m["project_id"] in project_ids and m["project_id"] in fetched and len(kept) < 3:
            kept.append(m)
        elif m["project_id"] not in dropped:
            dropped.append(m["project_id"])
    kept_ids = {m["project_id"] for m in kept}
    reqs = [{"text": r["text"], "covered_by": [p for p in r["covered_by"] if p in kept_ids]} for r in sample["requirements"]]
    return {
        "mode": "sample",
        "requirements": reqs,
        "matches": kept,
        "no_match_note": sample.get("no_match_note", ""),
        "dropped_ids": dropped,
        "tool_calls": sample["tool_calls"],
        "questions": sample["questions"],
        "model_calls": 0,
    }


def seed_workspace(db: Session, workspace_id: str) -> None:
    """Copy seed v1 into a workspace. Caller commits."""
    project_ids = {p["id"] for p in PROJECTS}
    for p in PROJECTS:
        db.add(Project(workspace_id=workspace_id, **p))
    for b in BRIEFS:
        sample = b["sample"]
        analysis = None
        if b["run_status"] in ("Analysed", "No match"):
            analysis = finalize_sample(sample, project_ids)
        brief = Brief(
            workspace_id=workspace_id,
            id=b["id"],
            received_at=b["received_at"],
            source=b["imports"][0][0],
            client_type=b["client_type"],
            title=b["title"],
            budget=b["budget"],
            brief_text=b["text"],
            run_status=b["run_status"],
            run_status_at=b["run_status_at"],
            decision=b["decision"],
            analysis=analysis,
            sample_analysis=sample,
            sample_text=b["text"],
        )
        db.add(brief)
        db.flush()
        for source, on, outcome in b["imports"]:
            db.add(BriefImport(workspace_id=workspace_id, brief_id=b["id"], source=source, imported_on=on, outcome=outcome))
        pos = 0
        for q in b.get("start_questions", []):
            db.add(Question(workspace_id=workspace_id, brief_id=b["id"], text=q["text"], reason=q["reason"], origin=q["origin"], position=pos))
            pos += 1
        if analysis:
            for q in analysis["questions"]:
                db.add(Question(workspace_id=workspace_id, brief_id=b["id"], text=q["text"], reason=q["reason"], origin="ai", position=pos))
                pos += 1


def clear_workspace(db: Session, workspace_id: str) -> None:
    """Delete every row of a workspace except the workspace itself (and usage_events)."""
    db.execute(delete(Question).where(Question.workspace_id == workspace_id))
    db.execute(delete(BriefImport).where(BriefImport.workspace_id == workspace_id))
    db.execute(delete(Run).where(Run.workspace_id == workspace_id))
    db.execute(delete(Brief).where(Brief.workspace_id == workspace_id))
    db.execute(delete(Project).where(Project.workspace_id == workspace_id))


def _csv(rows: list[dict]) -> str:
    out = io.StringIO()
    w = csv.writer(out, lineterminator="\n")
    w.writerow(["id", "received_at", "client", "title", "budget", "brief"])
    for r in rows:
        w.writerow([r["id"], r["received_at"], r["client"], r["title"], r["budget"], r["brief"]])
    return out.getvalue()


def _row(brief_id: str, text: str | None = None) -> dict:
    b = next(x for x in BRIEFS if x["id"] == brief_id)
    return {
        "id": b["id"],
        "received_at": b["received_at"],
        "client": b["client_type"],
        "title": b["title"],
        "budget": b["budget"],
        "brief": text if text is not None else b["text"],
    }


SAMPLE_CSV = _csv(
    [
        _row("INQ-2041"),
        _row("INQ-2044"),
        {
            "id": "INQ-2060",
            "received_at": "2026-12-18",
            "client": "Event agency",
            "title": "Ticket check-in app for events",
            "budget": "EUR 10,000",
            "brief": INQ_2060_TEXT,
        },
    ]
)
UPDATED_2041_CSV = _csv([_row("INQ-2041", UPDATED_2041_TEXT)])

# Built-in sample feed for "Pull from REST API" (seed v1). It stands in for an inquiry source
# such as a CRM or a website form endpoint. INQ-2041 and INQ-2045 carry exactly their stored text,
# so the first pull shows 1 new, 0 updated, 2 unchanged and a repeat pull 0 new, 0 updated,
# 3 unchanged (build-spec §4, F2).
SAMPLE_FEED_NAME = "Sample inquiry feed"
INQ_2061_TEXT = (
    "We're an architecture firm with about 40 staff. Clients ask for drawings and contracts by email, "
    "and we lose track of which version they have. We want a client portal where each client logs in, "
    "sees only their own projects, downloads the latest documents and leaves comments on a drawing. "
    "Our team should upload files and see who opened what. We'd like a first version by April."
)
SAMPLE_FEED_BRIEFS = [
    _row("INQ-2041"),
    _row("INQ-2045"),
    {
        "id": "INQ-2061",
        "received_at": "2026-12-18",
        "client": "Architecture firm",
        "title": "Client portal for project documents",
        "budget": "EUR 14,000",
        "brief": INQ_2061_TEXT,
    },
]
