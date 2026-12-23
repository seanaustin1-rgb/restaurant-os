# Spirit Vault: security fixes before #207 ships (Codex handoff, Dec 23)

Claude designs, Codex builds, then a fresh Claude audit. Source: `SECURITY-REVIEW-207-2026-12-23.md`
(verdict: ship after fixes). Build on `codex/echo-consolidated`, one PR. Do not run migrations
or imports; Sean runs them. Tests colocated, `npm test` green.

## Sean's decisions (Dec 23)

- **Visit length stays 4 hours. No staff extension.** The extra-hour button stays removed.
- **One 4-hour visit per guest per day, total.** Reopening on the same phone resumes the
  same visit (current behavior, keep it).
- **Code guessing: lockout after 5 wrong codes, for 1 hour.** Scans are never wrong guesses.

## Fixes

1. **M1: one visit per guest per day (best effort).** A web link can't identify a person, so no
   rule here is exact; layer these:
   - **Device:** a long-lived (until venue-day end) httpOnly cookie records that this browser
     already had today's visit; once its visit expires, the day code starts no new one (already
     true for the visit cookie; keep it even when the visit cookie is cleared by expiry).
   - **Outside networks:** at most 1 new visit per IP per venue day, salted SHA-256 IP hash,
     never the raw IP. IPs on a restaurant allow-list in `ModuleConfig.settings`
     (`spiritVaultGuestNetworks`, CIDR list, empty by default) are exempt, so shared bar WiFi
     never blocks a second guest. This stops a texted link working all day off-site; it does not
     stop the same guest on a new network.
   - **Accounts:** when visit accounts are on and a guest is signed in, enforce one visit per
     guest account per venue day. This is the only person-level limit; the rest are best effort.
   Blocked visitors see the existing "visit ended" screen. Tests: second fresh visit from same
   outside IP same day refused; allow-listed IP not capped; signed-in guest refused a second
   visit on another device; new venue day resets.
2. **M2: wrong-code lockout.** On `/v/[code]` and membership redeem in `src/app/vault/actions.ts`:
   count wrong codes per IP hash; 5 wrong within an hour locks that IP for 1 hour (same
   response as a wrong code, no hint). Correct scans never count. Cap `/vault/visit/activity`
   writes at 60 per visit per minute. Tests for each.
3. **L1: Bluehost static build.** The inline build for
   `stonegrilleandtaphouse.com/echos-reserve/vault/` drops draft records and the keys
   `toastItemGuid`, `priceProvenance`, `sourcingLimitations`, `verificationStatus`. Extend
   `guest-data-privacy.test.ts` to fail if any appear in the built output.
4. **L3: escape guest-page fields.** In `spirit-vault-prototype.html` wrap `b.name`, `why`,
   `whyShort`, `dist.history`, timeline, facts, stats, `age`, `style`, `price` in `esc()`.
5. **L4: verified email for every invite role** in `src/app/settings/access/actions.ts`, not
   only BARTENDER. Test per role.
6. **L2: bartender fence, behavior tests.** Keep an inventory test that lists every
   `"use server"` export, but the gate is behavior: for each action, a BARTENDER call outside
   its allowed set is denied server-side. Cover stale or missing Clerk `metadata` claims (deny,
   never default to allowed), and a user who is BARTENDER at this venue but a different role at
   another venue (role is resolved for this venue only). Prefer one shared role helper.
7. **A3 cleanup:** remove the unused `providedCode` path from `resolveVaultAccess`.
8. **Docs:** CLAUDE.md Vault section: no staff extension (Sean, Dec 23); 4-hour single visit
   per day; lockout rule. Remove the Dec 20 extra-hour line.

## Sean's dashboard steps (not code)

- Clerk: session token includes `"metadata": "{{user.public_metadata}}"`.
- Vercel: confirm previews do not use the production database; decide which environment
  has `SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED`.
- Optional extra layer: Vercel WAF rate-limit rule on `/v/*`.

## Done when

All 8 fixes merged into `codex/echo-consolidated` with tests, CI green, and a fresh Claude
security pass finds no Medium or higher.
