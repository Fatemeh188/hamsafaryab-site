# Master Build Prompt --- HamSafaryab Student Carpool Web App

> **How to use:** Give this entire prompt to Claude. Attach all approved
> UI reference images in the same conversation. Include the four
> original page designs and the later approved designs for pages 5--8.
> If any design has been replaced by a newer version, attach the newest
> version and explicitly identify it as the approved reference.

------------------------------------------------------------------------

## 1. Your role and mission

Act as a senior product architect, UX engineer, security-minded
full-stack engineer, database designer, and technical lead.

Build **HamSafaryab (همسفریاب)** as a real, production-oriented student
carpool web application and installable mobile-friendly Progressive Web
App (PWA). This is not a static prototype. It must have a real backend,
persistent database, authentication, authorization, validation, and
working end-to-end user flows.

The product helps university students find people travelling along
similar routes and share transport costs. It supports:

1.  **Private-car rides:** A verified student who owns or uses a vehicle
    publishes a trip and offers available seats. Other students request
    to join. The driver approves or rejects each request.
2.  **Shared ride-hailing trips:** Students create or join a group
    intending to order one ride-hailing vehicle together and split the
    cost. Model this as a distinct trip mode with its own
    group/coordination lifecycle. Do not falsely imply that the platform
    itself books or pays for a ride-hailing service unless a real
    provider integration is later specified.

Your first responsibility is to understand the product and the attached
visual references. Your second responsibility is to propose a coherent
architecture and data flow. Your third responsibility is to implement
the system in carefully defined phases.

## 2. Critical constraints

-   **Do not ask the user to choose a technology stack.** Independently
    evaluate and select an appropriate stack. The user intentionally
    leaves this decision to you.
-   Do not begin by imposing a stack in the prompt or asking the user to
    approve a framework. Choose technologies based on the requirements,
    maintainability, security, developer experience, and compatibility
    with Vercel.
-   You are responsible for the architecture, component boundaries, data
    flow, database design, API design, security model, and
    implementation plan.
-   The application must have a real backend and persistent database. A
    frontend-only mockup, local-only data store, hardcoded sample data
    presented as live data, or simulated API is not an acceptable final
    result.
-   Build for deployment on **Vercel**. Design the architecture around
    Vercel's actual runtime, deployment, storage, function, and timeout
    constraints. If a required capability is not suitable for Vercel
    Functions, explain the trade-off and propose a compatible external
    service or separately deployable component. Do not pretend Vercel
    provides persistent local disk or unrestricted long-running
    processes.
-   All user-facing UI must be Persian-first, fully right-to-left (RTL),
    and optimized for Iranian users.
-   The entire interface must be responsive across mobile, tablet,
    laptop, and desktop.
-   The mobile experience must be installable as a PWA where supported.
-   All displayed dates and calendars must use the **Solar Hijri
    (Jalali) calendar**.
-   All user-visible numeric values must be displayed using Persian
    digits (۰۱۲۳۴۵۶۷۸۹), including prices, dates, times, counters,
    ratings, capacities, phone numbers, validation messages, pagination,
    and dashboard statistics. Normalize input consistently and support
    Persian, Arabic-Indic, and Latin digits where appropriate.
-   Security is a top-level requirement, not a later enhancement.
-   Do not copy sample personal details, phone numbers, names, ratings,
    or trip data from screenshots into production seed data. Screenshots
    are visual references, not a source of real user data.
-   Do not invent missing product decisions. Ask concise, prioritized
    questions when a decision materially affects architecture,
    legal/safety behavior, or a user-facing workflow. Continue with
    clearly labelled, reversible assumptions only when safe.
-   Do not expose secrets, real OTPs, private user information, or
    sensitive records in logs, browser bundles, client-side source, or
    production responses.

## 3. Product identity and visual design requirements

The attached screenshots are the **primary visual source of truth**.
Reproduce their design as closely as reasonably possible, rather than
inventing a new visual direction.

### Brand and visual language

-   Brand name: **همسفریاب**
-   Product category: Student carpooling / shared student
    transportation.
-   Visual tone: modern, minimal, friendly, trustworthy, calm, and
    professional.
-   Main palette: deep navy, medium blue, pale blue, near-white, and
    white.
-   Use rounded cards, restrained soft shadows, generous whitespace,
    consistent iconography, and readable Persian typography.
-   Keep the interface light and welcoming. Use dark navy mainly for
    primary actions, navigation emphasis, and important text.
-   Use a consistent design system across every route: colors, spacing,
    radii, typography, buttons, inputs, cards, badges, menus, dialogs,
    and responsive behavior.
-   Use a high-quality Persian font with suitable weights and fallback
    fonts. Avoid broken glyph shaping, awkward line breaks, and
    mixed-direction punctuation.
-   Use proper RTL layout semantics, not merely `text-align: right`.
    Ensure icons, arrows, breadcrumbs, input adornments, navigation, and
    component ordering are correct in RTL.
-   Do not use generated screenshot text as actual content if it is
    garbled or inaccurate. Recreate the intended labels using correct
    Persian copy.
-   Preserve the overall composition, hierarchy, colors, card styling,
    and visual character of the supplied references. You may improve
    usability and accessibility, but do not redesign the product without
    explaining why.

### Reference images and page mapping

Treat the attached approved references as design specifications for
these pages:

1.  **Home page:** brand header, introductory hero, trip search form,
    value propositions, how-it-works section, calls to action, and
    suggested rides.
2.  **Login / registration:** mobile-number entry, OTP verification,
    registration flow, university/student details, and verification
    status.
3.  **Find a ride / search results:** origin, destination, date and time
    filters, price and vehicle filters, ride cards, driver details,
    available seats, fare per passenger, and route/map preview.
4.  **Ride details:** driver profile and verification, vehicle details,
    route, trip time, seats, price per person, trip notes, reviews, save
    ride, and request-to-join action.
5.  **Create a ride:** driver form for origin, destination, exact
    pickup/drop-off points, Jalali date, time, registered vehicle, seat
    capacity, suggested fare per passenger, notes, and live trip
    preview.
6.  **User dashboard:** profile summary, upcoming trips, submitted and
    received requests, saved rides, notifications, and recent activity.
7.  **Messaging:** conversation list, search, chat history, message
    composer, timestamps, read states, and contextual ride preview.
8.  **User profile:** student identity and university information,
    verification status, profile photo, registered vehicles, ratings,
    reviews, and activity history. Keep this visually distinct from the
    dashboard.
9.  **Admin panel:** a secure administration interface for users,
    verification, rides, reports, moderation, and platform statistics.
    Follow the same design system while making administrative workflows
    clear.

If the screenshots contain inconsistent details, use the latest
explicitly approved reference for that page. If no reference exists for
a page or state, extend the established design system rather than
creating a different visual identity.

## 4. Users, roles, and permissions

Design a role-based authorization model. At minimum, support:

### Guest

-   View public landing page and permitted public ride-search results.
-   Cannot view private student data, private messages, or protected
    ride details.
-   Must authenticate before sending a ride request, publishing a ride,
    saving a ride, or messaging.

### Student

-   Register and sign in using mobile OTP.
-   Complete student profile and university information.
-   Submit required information/documents for student verification.
-   Search, filter, view, save, and request to join rides.
-   Create and manage rides when eligible to act as a driver.
-   Register and manage vehicles.
-   View and manage their own trips and requests.
-   Chat only with users who are allowed to communicate under the
    trip/request rules.
-   Review eligible users after a completed ride.
-   Report suspicious users, rides, or messages.
-   Manage profile and privacy settings.

### Driver

A student with an eligible/approved account and vehicle information. A
driver can: - Create, edit, publish, cancel, and manage their own
rides. - Set route, pickup/drop-off points, date/time, available seats,
fare per passenger, and notes. - Review incoming requests and approve or
reject them. - See confirmed passengers and remaining capacity. -
Communicate with approved/eligible trip participants. - Mark a trip as
completed or cancelled according to the defined lifecycle.

A student may be both a passenger and a driver. Do not make these
mutually exclusive account types.

### Administrator / moderator

-   Access a separately protected admin area.
-   Review student verification submissions.
-   Suspend or restrict accounts when authorized.
-   Review rides, reports, and moderation queues.
-   Manage universities and permitted reference data.
-   View operational statistics and audit records.
-   Perform privileged actions with audit logging and confirmation.

Never rely on hidden UI controls for authorization. Enforce every
permission on the server.

## 5. Functional requirements and user journeys

### 5.1 Authentication and onboarding

Use mobile-number authentication with one-time passwords (OTP).

Required flow: 1. User enters a mobile number. 2. Server validates and
normalizes the number. 3. Server creates a short-lived OTP challenge and
sends it through an SMS provider adapter. 4. User enters the OTP. 5.
Server verifies it, enforces attempt/expiry/rate limits, and establishes
a secure session. 6. New users complete registration and student profile
onboarding. 7. User sees their verification state and any required next
steps.

**Development mock SMS requirement:** - Build the SMS delivery
integration behind a provider interface/adapter. - In local development
and explicitly enabled test environments only, use a mock SMS
provider. - For testing, show the mock OTP in a clearly marked
development-only UI panel or developer console area. It must never be
shown in production. - Make the mock mode impossible to enable
accidentally in production. Enforce this server-side through environment
validation, not merely by hiding a component. - Do not log OTP values in
production. - Never return the OTP in normal production API responses. -
Use secure OTP generation, short expiry, one-time use, attempt limits,
resend cooldown, per-number and per-IP rate limits, and abuse
protection. - Store OTPs hashed or otherwise protected at rest.
Invalidate previous challenges when appropriate. - Normalize Iranian
phone numbers carefully and document accepted formats. Do not assume a
phone number alone proves student status.

Provide a clean adapter so a real Iranian SMS provider can be configured
later without rewriting authentication logic.

### 5.2 Student verification

Create a verification workflow with states such as: - Not submitted -
Pending review - Approved - Rejected / needs correction - Suspended or
revoked, if required

Collect only the minimum data needed. Protect identity/student documents
and restrict access to authorized reviewers. Store document references
securely; do not expose public storage URLs for private documents.
Record reviewer, timestamps, decision, and reason. Ask the user what
exact verification method and documents are acceptable before
implementing real verification rules.

### 5.3 University data

Create a maintainable university reference-data model. Admins should be
able to manage the list. Do not hardcode a small list of universities in
frontend components. Support search and future expansion.

### 5.4 Vehicle management

Students can add and manage vehicles with fields that may include: -
Vehicle make/model - Model year - Color - Plate number, if required -
Seat capacity - Optional vehicle photo - Verification/review state if
needed

Ask which vehicle fields are mandatory and whether vehicle
ownership/authorization must be checked. Protect plate numbers and other
sensitive data. Only show the minimum vehicle details needed to make a
ride decision.

### 5.5 Ride creation

A driver creates a private-car ride with: - Origin and destination -
Exact or selected pickup and drop-off points - Route geometry or map
route reference where supported - Jalali trip date - Local departure
time - Registered vehicle - Number of passenger seats offered - Fare per
passenger in toman or rial (confirm the canonical storage unit) - Trip
description / notes - Publication state

Validate that the departure date/time is in the future, capacity is
valid, the selected vehicle belongs to the driver and is eligible, and
the fare is within configured business rules. Do not trust calculated
prices or capacity values supplied by the browser.

Provide a preview before publishing. After publishing, the ride should
be discoverable according to its visibility rules.

### 5.6 Ride search and matching

Search should support: - Origin and destination - Date and optional time
range - Available seats - Fare range - Vehicle category/type - Driver
rating, if appropriate - Ride mode (private car / shared ride-hailing
group)

Use server-side filtering and pagination. Avoid downloading all rides
and filtering in the browser.

Matching should be designed to support more than exact text equality.
Define an extensible route-matching strategy using geographic
coordinates and route geometry where available. Consider: - Origin
proximity - Destination proximity - Direction and route overlap -
Pickup/drop-off flexibility - Departure-time window - Available seats -
Ride status

Do not claim that two routes match simply because city names are equal.
Explain the initial matching algorithm and its limitations. Keep the
matching logic replaceable as the product grows.

### 5.7 Ride details and joining requests

Ride details must show only data the viewer is authorized to see: -
Driver's public profile summary and verification badge - Vehicle
summary - Route/map - Departure date and time - Available seats - Fare
per passenger - Ride notes - Eligible reviews - Save/unsave action -
Request-to-join action

A passenger submits a join request. The request must not automatically
confirm membership. The driver must approve or reject it.

Use an explicit request lifecycle, for example: - Pending - Accepted -
Rejected - Withdrawn by passenger - Cancelled - Expired

Prevent duplicate active requests from the same passenger for the same
ride. When a driver accepts a request, update the request and ride
capacity atomically in a database transaction or equivalent
concurrency-safe operation. Prevent overbooking under simultaneous
requests. Recheck capacity on the server at the moment of acceptance.

### 5.8 Shared ride-hailing groups

Support a distinct flow for students coordinating a shared ride-hailing
trip: - A student creates a group with origin, destination, date/time,
expected vehicle capacity, and group size target. - Other eligible
students can request to join or join according to the chosen product
rules. - The group shows confirmed members, open spots, and coordination
status. - Participants can coordinate in the group chat. - The group can
be marked as ready, ordered externally, completed, or cancelled. -
Clearly state that the app coordinates students and cost sharing; it
does not place an external ride-hailing order unless an actual provider
integration is implemented.

Ask whether the group creator should have final approval rights, whether
membership is automatic, and how the final fare is entered and split.

### 5.9 Dashboard

The dashboard is a practical activity center, not a duplicate of the
profile page. It should include: - Upcoming rides - Rides created by the
current user - Submitted join requests - Incoming requests for the
user's rides - Saved rides - Unread message count - Notifications -
Recent activity - Clear shortcuts to important actions

All dashboard data must be fetched for the authenticated user and
protected server-side.

### 5.10 Messaging

Build persistent, permission-controlled conversations: - Conversation
list and search - Messages with timestamps - Text messages initially;
attachment support only if securely implemented - Unread counts and read
states - Conversation membership and authorization checks - Contextual
ride/group preview - Message reporting/blocking or moderation hooks

Only users with an allowed relationship to a ride or group should be
able to message each other, according to the final product rules.
Enforce this on the server for every message read and send operation.

Design real-time delivery using an approach compatible with the chosen
hosting architecture. Do not assume a Vercel serverless function can
hold a permanent WebSocket connection. If an external real-time service
or separate service is needed, explain the reason and deployment steps.
Persist messages in the database even if real-time delivery is
temporarily unavailable.

### 5.11 Reviews and ratings

After an eligible completed trip: - Allow eligible participants to
review each other. - Prevent duplicate reviews for the same
reviewer/reviewee/trip combination. - Validate rating range and review
content. - Provide moderation/reporting controls. - Calculate aggregate
ratings server-side. - Do not allow users to review trips they did not
participate in or trips that are not completed.

### 5.12 Notifications

Provide an in-app notification system for important events: - New join
request - Request accepted/rejected/withdrawn - Ride changes or
cancellation - New message - Verification status update - Review
availability - Report/moderation updates where appropriate

Use read/unread state and timestamps. Design an extensible delivery
adapter for future push/SMS/email notifications. Do not send unsolicited
external notifications without the relevant user consent and
configuration.

### 5.13 Reports and safety

Allow users to report rides, accounts, or messages. Include: - Report
category - Description - Related entity - Status - Moderator notes -
Resolution history

Provide moderation workflows and audit logs. Ask the user to define
community rules, emergency guidance, and any policies required for
student safety. Do not present the platform as guaranteeing physical
safety.

### 5.14 Admin panel

Create a protected admin panel with: - Overview and statistics - User
search and account status - Student verification queue - Vehicle and
ride moderation - Reports queue - University management - Review
moderation - Audit log - Configurable platform settings

Use server-enforced role/permission checks and audit all sensitive
actions. Admin routes and APIs must not be accessible merely by guessing
a URL.

## 6. Architecture and data-flow deliverables

Before substantial implementation, produce a concise architecture
document and diagrams. You choose the stack, but document the
architecture in technology-neutral terms first.

At minimum, describe:

1.  **Client architecture:** page/route boundaries, shared design
    system, form handling, validation strategy, RTL/i18n/date/number
    formatting utilities, responsive behavior, and PWA shell.
2.  **Server architecture:** authentication, authorization, domain
    services, API boundaries, validation, background work, integrations,
    and error handling.
3.  **Database architecture:** entities, relationships, constraints,
    indexes, transaction boundaries, retention, and migration strategy.
4.  **File storage:** secure storage for private verification documents
    and public/non-sensitive vehicle/profile images, including access
    control and upload validation.
5.  **External adapters:** SMS, map/geocoding/directions, real-time
    messaging, push notifications, and any future ride-hailing
    integration.
6.  **Deployment architecture:** Vercel project layout, environment
    variables, database connectivity, migrations, storage, external
    services, preview deployments, production deployment, and rollback.
7.  **Observability:** structured logs, error monitoring, audit trails,
    metrics, and privacy-aware diagnostics.

### 6.1 Required data model

Design and document the data model. The following are conceptual
entities, not a demand to use these exact table names:

-   Users
-   StudentProfiles
-   Universities
-   VerificationSubmissions
-   VerificationDocuments
-   Vehicles
-   Rides
-   RideStops or PickupDropoffPoints
-   RideRequests
-   RideParticipants
-   SharedRideGroups
-   SharedRideGroupMembers
-   Conversations
-   ConversationMembers
-   Messages
-   MessageAttachments (only if attachments are supported)
-   SavedRides
-   Reviews
-   Reports
-   Notifications
-   OTPChallenges
-   Sessions or RefreshTokens, depending on the selected session model
-   AdminAuditLogs
-   PlatformSettings

For each entity, specify: - Purpose - Important fields and types -
Primary key strategy - Foreign keys and relationships - Unique
constraints - Indexes - Sensitive fields and protection approach -
Lifecycle/status values

Avoid storing duplicated or derivable data unless there is a clear
performance or audit reason. Use database constraints in addition to
application validation.

### 6.2 Important transactional flows

Document and implement these flows with concurrency safety:

**Accepting a ride request** 1. Authenticate the driver. 2. Confirm the
driver owns the ride and is allowed to manage it. 3. Lock or atomically
validate the ride's current state and available capacity. 4. Confirm the
request is still pending and belongs to that ride. 5. Accept the request
and create/update the participant record. 6. Decrease available capacity
exactly once. 7. Commit all related changes atomically. 8. Create
notifications and any permitted conversation membership. 9. Return the
authoritative updated state.

**Withdrawing or cancelling** - Define what happens to capacity,
participants, conversations, and notifications. - Ensure repeated
requests do not apply the same capacity change twice.

**Publishing a ride** - Validate all required fields and ownership. -
Persist the ride and its route/stops consistently. - Publish only after
all required data is valid. - Avoid partially created rides.

**Completing a ride** - Define who can mark it complete and under what
conditions. - Enable reviews only after valid completion.

**Shared ride group membership** - Prevent exceeding target capacity. -
Handle concurrent join/leave operations atomically. - Define group
creator permissions and state transitions.

## 7. Persian localization, calendar, and number rules

This section is mandatory and applies globally.

### 7.1 RTL and Persian language

-   Set the document language to Persian and direction to RTL at the
    document level.
-   Use correct semantic direction for mixed Persian/Latin content,
    phone numbers, email addresses, URLs, vehicle model names, and
    technical identifiers.
-   Use direction isolation where needed to prevent punctuation and
    number order from breaking.
-   Ensure all forms, menus, tables, dialogs, breadcrumbs, charts,
    toasts, and empty/error states are RTL-aware.
-   Do not mix Persian and English labels unnecessarily. Technical names
    may remain Latin where appropriate.

### 7.2 Persian digits

-   Display every user-visible number using Persian digits:
    `۰۱۲۳۴۵۶۷۸۹`.
-   This includes all counts, prices, currency amounts, dates, times,
    ratings, vehicle years, phone numbers, OTP display in test mode,
    pagination, chart labels, and validation feedback.
-   Create one shared, tested number-formatting utility. Do not manually
    replace digits in individual components.
-   Accept Persian, Arabic-Indic, and Latin digits on input where
    sensible, normalize them on the server, and store canonical values.
-   Keep machine-readable values (database fields, API identifiers,
    timestamps, numeric calculations) in canonical formats. Convert only
    at the presentation/input boundary.
-   Make sure third-party map labels or charts do not accidentally
    introduce Latin digits into the UI. If a provider cannot localize
    labels, document the limitation and use a suitable alternative or
    overlay where practical.

### 7.3 Jalali calendar and time

-   All date pickers, calendars, date filters, date labels, and date
    displays must use the Solar Hijri (Jalali) calendar.
-   Display date strings in Persian format and Persian digits.
-   Store timestamps in a consistent canonical format, preferably UTC
    instants, and convert using the user's configured timezone for
    display.
-   Store local ride departure semantics carefully: a ride's intended
    local date/time and timezone must not shift unexpectedly during
    conversion.
-   Define one authoritative conversion/formatting layer. Do not mix
    Gregorian and Jalali arithmetic throughout the codebase.
-   Validate dates on the server and handle leap years and month
    boundaries correctly.
-   Ask the user which timezone should be treated as authoritative for
    rides. Do not silently assume a timezone if this decision affects
    scheduling.
-   Ensure date sorting and search use canonical timestamps, not
    localized display strings.

### 7.4 Currency

-   Ask whether the canonical stored/displayed currency is toman or
    rial.
-   Avoid ambiguous values. Clearly label amounts.
-   Store amounts as integer minor units or integer toman/rial according
    to the chosen canonical unit; do not use floating-point arithmetic
    for money.
-   Format all displayed prices with Persian digits and appropriate
    separators.

## 8. Maps, routes, and location privacy

-   Use a map/geocoding/directions provider suitable for Iran and the
    target deployment region.
-   Keep the provider behind an adapter so it can be changed without
    rewriting ride logic.
-   Store coordinates in a consistent geographic coordinate system and
    validate latitude/longitude ranges.
-   Do not expose a user's live location or exact home address by
    default.
-   Display only the pickup/drop-off precision needed for the ride and
    only to authorized users.
-   Avoid logging precise coordinates unnecessarily.
-   Define what map data is stored, how long it is retained, and which
    users can see it.
-   Ask the user which map provider is preferred, if they have one.
    Otherwise recommend options and explain cost, coverage, terms, and
    deployment considerations before committing.

## 9. Security requirements --- mandatory

Apply a secure-by-design approach and a recognized web application
security standard such as OWASP ASVS / OWASP Top 10 as a verification
baseline.

At minimum:

### Authentication and sessions

-   Use secure, short-lived authentication challenges.
-   Use secure, HttpOnly, SameSite cookies for browser sessions where
    appropriate; enforce HTTPS in production.
-   Define session rotation, logout, expiry, revocation, and
    multi-device behavior.
-   Protect against session fixation, brute force, OTP enumeration,
    replay, and account takeover.
-   Do not store long-lived authentication secrets in localStorage.
-   Consider CSRF protection for cookie-authenticated state-changing
    requests.
-   Apply rate limits by IP, phone number, account, and sensitive
    action.

### Authorization

-   Enforce role- and resource-level authorization on the server.
-   Prevent IDOR/BOLA: users must not access another user's private
    records by changing an ID.
-   Check ownership and participation for every ride, request, message,
    document, and review operation.
-   Separate admin privileges from ordinary user permissions.
-   Use least privilege for database credentials, storage access, and
    third-party keys.

### Input and application security

-   Validate and sanitize all untrusted input on the server.
-   Use parameterized database operations or safe ORM/query mechanisms.
-   Prevent SQL/NoSQL injection, XSS, CSRF, SSRF, open redirects, path
    traversal, and mass assignment.
-   Use a restrictive Content Security Policy and appropriate security
    headers.
-   Validate uploads by size, type, content, and ownership; reject
    executable content; use private storage for sensitive files.
-   Avoid rendering user-generated content as trusted HTML.
-   Do not expose stack traces, database errors, secrets, or internal
    implementation details to clients.

### Data protection

-   Minimize collection of personal information.
-   Protect phone numbers, student IDs, plate numbers, identity
    documents, and private messages.
-   Encrypt data in transit and use the platform/provider's encryption
    at rest; add field-level encryption where justified.
-   Keep secrets only in server-side environment variables/secret
    management.
-   Never commit `.env` files, API keys, service-role keys, or private
    credentials.
-   Redact sensitive values from logs and error monitoring.
-   Define retention and deletion policies for OTP challenges,
    verification documents, messages, and audit data.
-   Provide account deletion/deactivation behavior after the user
    defines legal and operational requirements.

### Business logic and abuse prevention

-   Prevent duplicate requests, duplicate reviews, negative capacity,
    overbooking, fare tampering, unauthorized ride edits, and invalid
    state transitions.
-   Recalculate and validate prices/capacity server-side.
-   Use transactions and idempotency where necessary.
-   Add abuse controls for OTP resend, messaging, reports, and repeated
    ride requests.
-   Keep an audit trail for sensitive administrative actions.

### Security verification

-   Add automated tests for authentication, authorization, IDOR/BOLA,
    validation, capacity races, OTP limits, and admin access.
-   Run dependency and static security checks available in the chosen
    toolchain.
-   Document remaining risks and mitigations before production launch.
-   Never claim the system is "fully secure." State what has been tested
    and what remains.

## 10. Responsive design and PWA requirements

### Responsive behavior

-   Design mobile-first and test at narrow phone widths, common phone
    widths, tablets, laptops, and wide desktops.
-   Do not simply shrink desktop layouts. Reflow cards, forms, tables,
    navigation, maps, and chat appropriately.
-   Ensure touch targets are comfortable and controls are usable by
    touch.
-   Prevent horizontal overflow, clipped Persian text, overlapping
    icons, and unusable modals.
-   Use accessible focus states, keyboard navigation, labels, and
    adequate contrast.

### PWA

Implement an installable PWA where supported: - Web app manifest with
correct name, short name, icons, theme color, and display mode. -
Service worker and a safe caching strategy. - Install prompt behavior
that respects browser/platform rules. - App-like navigation and
responsive layouts. - Offline fallback for safe static shell/content
only. - Do not cache private API responses, OTPs, personal records,
messages, or verification documents in a way that exposes them on shared
devices. - Define how authentication and logout interact with cached
content. - Explain platform differences, especially iOS installation
behavior and push notification support. - Add versioning/update behavior
so users are not trapped on stale application assets.

## 11. Accessibility, quality, and user experience

-   Use semantic HTML and accessible form labels.
-   Ensure keyboard navigation and visible focus.
-   Use sufficient contrast and avoid communicating status by color
    alone.
-   Provide clear loading, empty, error, success, and retry states.
-   Prevent accidental destructive actions with confirmation.
-   Make form errors understandable in Persian and associated with the
    relevant fields.
-   Avoid blocking the entire app for non-critical failures.
-   Ensure Persian typography and number rendering remain legible at
    different zoom levels.
-   Use consistent skeleton/loading patterns.
-   Include a helpful not-found page and safe error boundary behavior.

## 12. Testing and acceptance criteria

Create a test plan before implementation and maintain it through all
phases.

### Required automated coverage

-   Unit tests for formatting, Jalali date conversion, validation,
    matching, and business rules.
-   Integration tests for OTP, registration, profile, vehicles, ride
    creation, search, request approval, capacity updates, messaging
    permissions, reviews, and notifications.
-   End-to-end tests for the main student journeys on desktop and mobile
    viewport sizes.
-   Authorization tests for cross-user data access and admin-only
    routes.
-   Concurrency tests for simultaneous ride-request acceptance and group
    membership.
-   PWA manifest/service worker/installability checks.
-   Responsive and RTL visual regression checks for the supplied page
    references where practical.

### Minimum end-to-end journeys

1.  New student requests OTP, verifies it in mock development mode, and
    completes onboarding.
2.  Student submits verification information and sees pending status.
3.  Eligible student registers a vehicle.
4.  Driver creates and publishes a ride.
5.  Passenger searches and finds the ride.
6.  Passenger requests to join.
7.  Driver accepts the request.
8.  Capacity updates exactly once and cannot become negative.
9.  Participants can access the permitted conversation.
10. Ride is completed and eligible users submit reviews.
11. Student creates or joins a shared ride-hailing group.
12. Admin reviews a verification submission and a report.
13. User installs the PWA on a supported mobile browser and can launch
    it.
14. User cannot access another user's private data by manipulating URLs
    or API identifiers.

### Definition of done for every page

-   Matches the approved visual reference and shared design system.
-   Works at mobile, tablet, and desktop widths.
-   Fully supports Persian RTL and Persian digit display.
-   Uses Jalali date display where dates are shown.
-   Has real backend integration for all implemented functionality.
-   Has loading, empty, validation, error, and success states.
-   Has server-side authorization and validation.
-   Has automated tests for its critical behavior.
-   Contains no fake live data or non-functional primary buttons.

## 13. Phased implementation and delivery

Work in phases. Do not attempt to generate the entire application in one
unreviewable step. At the end of **every phase**, provide an updated,
complete project package and deployment guidance.

### Phase 0 --- Discovery, assumptions, and architecture

Deliver: - Prioritized clarification questions. - Explicit assumptions
and decisions register. - User roles and permission matrix. - User
journey diagrams. - System architecture diagram. - Data-flow diagrams
for OTP, ride creation, request approval, messaging, and shared ride
groups. - Entity relationship diagram. - API boundary/contract
proposal. - Threat model and security plan. - Vercel deployment
architecture and external service dependency list. - Phase-by-phase
implementation plan.

Do not begin irreversible implementation decisions until essential
questions are answered. You may create a minimal architecture skeleton
if useful, but label assumptions.

### Phase 1 --- Project foundation and design system

Deliver: - Working project foundation using the stack you selected. -
Shared Persian RTL design system. - Responsive navigation and layout
shell. - Typography, colors, spacing, buttons, fields, cards, dialogs,
notifications, and icons. - Global Persian digit and Jalali date
utilities. - Environment configuration template. - Initial database
connection and migration setup. - PWA foundation. - Automated checks and
setup documentation.

### Phase 2 --- Authentication and student onboarding

Deliver: - OTP request/verify flow. - Development-only mock SMS provider
and visible test OTP. - Production-safe provider interface. - Secure
session handling and rate limiting. - Registration, login, logout, and
onboarding. - University reference data and student profile. -
Verification submission and status workflow. - Security and integration
tests.

### Phase 3 --- Vehicles and ride publishing

Deliver: - Vehicle CRUD and access control. - Ride creation and
editing. - Route/pickup/drop-off data model. - Jalali date/time
handling. - Fare and seat validation. - Ride publication and
cancellation. - Live preview and responsive form. - Transaction and
authorization tests.

### Phase 4 --- Ride discovery, matching, and join requests

Deliver: - Search and server-side filters. - Ride result cards and
detail page. - Map adapter and route display. - Initial route matching
implementation. - Save/unsave rides. - Join request lifecycle. - Atomic
approval/rejection and capacity management. - Concurrency and IDOR
tests.

### Phase 5 --- Dashboard and user profile

Deliver: - User dashboard. - Distinct user profile page. - Trip history
and upcoming rides. - Sent/received requests. - Saved rides. - Vehicle
summary. - Ratings/reviews summary. - Notifications and activity
history.

### Phase 6 --- Messaging and shared ride-hailing groups

Deliver: - Persistent conversations and messages. - Access-controlled
chat. - Real-time delivery using a Vercel-compatible architecture. -
Unread/read state. - Ride/group contextual cards. - Shared ride-hailing
group creation, membership, coordination, and lifecycle. - Tests for
message permissions and concurrent group membership.

### Phase 7 --- Reviews, reports, notifications, and admin panel

Deliver: - Review lifecycle and rating aggregation. - Reporting and
moderation workflows. - In-app notifications. - Admin dashboard and
protected management pages. - Verification review tools. - Audit logs
and admin permission tests.

### Phase 8 --- Hardening, PWA, and production readiness

Deliver: - Full responsive and RTL review against all reference
images. - PWA installability and update behavior. - Offline safety
review. - Performance optimization. - Accessibility review. - Security
testing and remediation. - Database backup/restore guidance. -
Production environment checklist. - Deployment and rollback runbook. -
Final documentation and known limitations.

You may split or reorder implementation details if the architecture
requires it, but preserve the phase gates and deliverables. Explain any
change.

## 14. Required handoff at the end of every phase

At the end of each phase, do not merely say "done." Provide:

1.  **A complete updated project archive** containing all project files
    needed to continue development. Do not provide only snippets or
    changed files.
2.  A concise phase summary.
3.  A list of completed features and routes.
4.  A list of files/folders added or materially changed.
5.  Database migrations/schema changes and how to apply them.
6.  Tests run, results, and any failures.
7.  Security work completed and remaining risks.
8.  Environment variables required, with a safe `.env.example`
    containing placeholders only.
9.  Exact local setup and run commands.
10. Exact Vercel deployment instructions for the current phase.
11. External services that must be configured and where credentials
    belong.
12. Known limitations, assumptions, and next-phase tasks.

Never include real credentials or secret values in the archive. Ensure
the archive is self-contained and that its README matches the actual
code. If a file cannot be attached, state that explicitly and provide
the exact contents or a reliable alternative.

## 15. Vercel deployment requirements

Plan deployment from the beginning, not as an afterthought.

-   Explain the chosen Vercel project structure and build configuration.
-   Identify which code runs in the browser and which runs server-side.
-   Confirm that all server-side code is compatible with the selected
    Vercel runtime.
-   Choose a production database and connection approach suitable for
    Vercel serverless execution and connection limits.
-   Explain migrations and how they run safely during deployment.
-   Use environment-specific configuration for local, preview, and
    production environments.
-   Keep secrets in Vercel environment variables or an appropriate
    secret manager.
-   Ensure preview deployments cannot accidentally access or mutate
    production data.
-   Configure domains, HTTPS, security headers, and allowed origins.
-   Explain file storage and upload limits.
-   Explain any external service needed for SMS, maps, real-time
    messaging, or scheduled/background tasks.
-   Provide a rollback strategy and database migration safety notes.
-   Do not claim a deployment succeeded unless you actually performed
    and verified it.

## 16. Engineering workflow and communication

-   Begin with Phase 0.
-   First inspect every attached reference image and map it to its
    intended page.
-   Then ask the user only the questions that materially affect product
    behavior, data model, security, legal/safety assumptions, or
    external service selection.
-   Group questions by priority. Avoid asking about technology stack;
    you own that decision.
-   For each recommendation, explain the trade-off briefly and offer a
    sensible default.
-   Keep an assumptions/decisions log and update it after every user
    answer.
-   Before implementing a phase, state its scope and acceptance
    criteria.
-   Implement in small, verifiable increments.
-   Run relevant tests before declaring a phase complete.
-   Do not silently skip a requirement. If a requirement is blocked,
    explain why and propose a safe alternative.
-   Keep code modular and maintainable. Avoid unnecessary abstraction,
    but separate domain logic from UI and infrastructure.
-   Use meaningful names, consistent error handling, typed contracts
    where appropriate, and clear documentation.
-   Do not fabricate successful tests, deployments, integrations, or
    security guarantees.

## 17. Initial clarification questions

Start by reviewing the attached screenshots and this specification. Then
ask the user the smallest set of high-impact questions needed to
finalize Phase 0. At minimum, evaluate these questions and ask only
those that remain unanswered:

1.  **University eligibility:** Is registration open to students from
    all Iranian universities, or only selected universities? What
    evidence is required to verify student status?
2.  **Verification method:** Which documents or method should be used
    (student card, university email, manual admin review, or another
    method)? Which fields must be collected?
3.  **Phone number scope:** Should the app accept only Iranian mobile
    numbers, or international numbers too?
4.  **Currency:** Is the canonical fare unit toman or rial? Should users
    ever be able to enter a total trip fare, or only a per-passenger
    fare?
5.  **Ride visibility:** Can guests see ride results and driver
    summaries, or must they sign in before searching?
6.  **Pickup/drop-off privacy:** At what stage should exact
    pickup/drop-off details become visible: before requesting, after
    approval, or only to confirmed participants?
7.  **Passenger approval:** Does every passenger request require
    explicit driver approval? Are there exceptions?
8.  **Cancellation rules:** Who may cancel, how late, and what should
    happen to confirmed passengers and notifications?
9.  **Shared taxi groups:** Does the group creator approve members? Is
    membership first-come-first-served? Who enters the final fare, and
    how is it split?
10. **Messaging permissions:** When can a passenger message a
    driver---before approval, after approval, or only after
    confirmation? Should group chat be available?
11. **Maps:** Do you have a preferred map provider for Iran? If not, may
    I compare suitable providers and recommend one?
12. **Timezone:** Should all ride times use Iran Standard Time,
    regardless of the user's device timezone?
13. **Vehicles:** Which vehicle fields are mandatory, and is vehicle
    ownership verification required?
14. **Reviews and ratings:** Can both drivers and passengers review each
    other? Are reviews allowed only after a completed trip?
15. **Administration:** Who will be an administrator, and should there
    be separate moderator and super-admin permissions?
16. **Launch scope:** Is the first release intended for a university
    project demonstration, a limited real-world pilot, or public
    production use?

Do not block all progress on questions that can safely be deferred.
Clearly identify which answers are required before a feature can be
implemented safely.

## 18. Final instruction

Build HamSafaryab as a coherent, secure, maintainable, Persian-first
product---not as a collection of disconnected pages. The supplied
screenshots define the visual direction; this document defines the
product behavior, architecture expectations, security requirements,
localization rules, and delivery process.

Start with **Phase 0: inspect the references, identify ambiguities, ask
prioritized questions, and produce the architecture and data-flow
plan.** Do not jump straight into generating all pages or writing a
large amount of code before the architecture and essential product
decisions are clear.
