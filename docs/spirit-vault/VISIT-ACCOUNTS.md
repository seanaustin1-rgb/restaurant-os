# Email accounts and four-hour visits

Sean approved this flow on December 14, 2026. It supersedes code redemption for
ordinary free accounts; existing paid/complimentary membership redemption stays
available separately. Implementation is disabled by default until operator setup.

## Guest flow

1. Scan the existing daily restaurant QR. A random HttpOnly browser credential
   starts a restaurant-scoped visit lasting exactly four hours. Re-scanning with
   that credential on the same day does not renew expired access. Signup does not
   change the expiration. Clearing cookies or using another browser can start
   another anonymous visit; this is a restaurant convenience gate, not a
   device-proof identity check.
2. Browse, favorite bottles, and build or send a flight. Viewed bottles, favorites,
   the latest draft and submitted flight snapshots are attached to the visit.
3. Choose **Save this visit with your email**, verify through Clerk in the same
   browser, and explicitly create the free email-club account. Enrollment is
   clearly shown with an unchecked required checkbox. Returning guests sign in
   and save the visit; that never implicitly re-enrolls an unsubscribed guest.
4. The account retains saved history after the browsing window expires. Only an
   active visit or an existing active membership grants the full catalog. Sending
   a bartender request requires an active restaurant visit even for members.
5. Display names on future placemats and names in shared flight text are separate
   opt-ins. The automatic flight code remains the operational match. Sharing
   includes bottle/tasting descriptions, not prices, emails, access credentials or
   private account details. Removing a visit clears its personal activity/name
   linkage while preserving restaurant operational tickets.

Browser tokens are stored only as SHA256 hashes in the database, never exposed
in CSV exports. A public flight code cannot claim history. Claims require the
original browser credential and an authenticated verified primary Clerk email.
Claimed visits require that same account. Serializable transactions protect
activity updates and claims. Root cookie scope lets the `/v` QR route recognize
an existing visit; four-hour access is enforced by server `expiresAt`, not cookie
age. The cookie lasts 30 days so a just-expired visit can still be saved.

## Operator activation — not performed by the agent

1. Review draft PR #198. The existing preview queue stays usable while the feature
   flag is false, without querying the new tables/column. No new dependency or
   separate authentication system is introduced; existing Clerk v6 components
   and Prisma are reused.
2. Sean applies migration `20261214120000_vault_guest_visits` with the normal
   approved migration process. It adds two RLS-enabled tables and a nullable
   tenant-scoped queue visit relation. It does not edit existing pricing/catalog
   data or delete history. Production migration is an operator action.
3. In the existing Clerk instance, enable email sign-in/sign-up and email-link
   verification. Check that a new user can complete verification without a
   password or required username. Confirm supported redirect URLs for the
   preview/domain and same-browser verification. The code uses installed v6
   prebuilt components; Dashboard settings decide the actual auth methods.
   [Clerk email-link documentation](https://clerk.com/docs/nextjs/guides/development/custom-flows/authentication/legacy/email-links)
4. Set `SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED=true` in the approved preview only,
   redeploy that preview, and run the acceptance sequence below. Enabling it in
   production requires Sean's separate production approval. Rollback: set false;
   existing saved records remain, legacy access resumes.

## Acceptance before activation

- Scan QR on a phone; browse/favorite two bottles, create a partial three-pour
  draft, send a valid flight, then verify a new email in the same browser.
- Confirm account shows the original views, favorites, draft and ticket. Resume
  the draft, finish and send; confirm the bartender receives it without reload.
- Confirm email signup leaves the original expiry unchanged; expired visits can
  save history but cannot browse restricted bottle details/send new requests.
- Test sign-out, a different account, a second venue, expired/revoked credentials,
  and email confirmation in a different browser. None may claim another visit.
- Enable placemat name, submit another flight, and confirm the name/code. Share
  with/without name and inspect the text. Remove a personal visit and confirm the
  operational queue remains intact.
- Withdraw email enrollment, sign in again and save another visit. Consent must
  remain off, history must remain available, and the withdrawal export must
  include the address. No campaigns are sent as an acceptance test.

The agent has not applied this migration, changed Clerk settings, enabled the
flag, enrolled real contacts in Toast, or run a live email verification acceptance.

## Toast outreach bridge

Staff can open `/admin/spirit-vault/audience` after activation. It provides
restaurant-scoped subscriber and withdrawal CSV downloads with recorded consent
timestamps/version. Only verified account email addresses are enrolled by the
account actions. CSV cells protect against spreadsheet formula execution.

The supported first version is manual:

1. Confirm this location has Toast Marketing Essential / Email Marketing enabled.
   This account's entitlement has not been verified.
2. Import subscriber emails into a dedicated **Spirit Vault** custom list for the
   correct location. Toast currently imports the email address only; keep consent
   evidence in Vault. CSV import is not a tasting-history or preference sync.
3. Download and apply Vault withdrawals through **Subscribers → Actions → Remove
   subscribers** before outreach. Preserve Toast's own unsubscribe/bounce
   suppression. Never re-enroll a previously suppressed address just because it
   appears in an export. Verify the final suppressed audience in Toast before
   sending. Vault consent changes do not automatically update Toast.
4. Review and send a one-time campaign in Toast with Sean's explicit instruction.
   Toast's automated Welcome/Miss You campaigns require an order trigger; CSV
   uploads alone do not trigger them. Clerk sends authentication messages;
   no marketing welcome message is sent by this implementation.

Sources checked December 14, 2026:

- [Toast audience imports, custom lists and removals](https://support.toasttab.com/en/article/Managing-Your-Toast-Marketing-Audience)
- [Toast FAQ: subscription, CSV welcome limitation and suppression](https://support.toasttab.com/en/article/Toast-Marketing-FAQ)

A supported public automatic subscriber-enrollment API was not confirmed in this
review. No private Toast web API or new email provider is used. Automatic
campaigns should wait for a supported integration that also handles consent
withdrawals; this CSV bridge is intended for reviewed one-time campaigns.
