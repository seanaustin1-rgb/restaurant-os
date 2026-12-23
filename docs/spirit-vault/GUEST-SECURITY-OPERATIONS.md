# Vault guest security rollout

- Review pending migration `20261223150000_vault_guest_security` and the target before Sean applies it. No migration or import is part of the PR verification.
- Set a stable private `SPIRIT_VAULT_RATE_SECRET` in each intended environment. Never expose it as `NEXT_PUBLIC_*`. On Vercel the app accepts only the single IP from Vercel's forwarding header. Verify that header in the isolated preview. A missing address cannot start a new visit.
- Use `ModuleConfig` for the intended restaurant: `moduleKey = spiritVaultGuestNetworks`, `settings = { "spiritVaultGuestNetworks": ["<public egress CIDR>"] }`. No networks are exempt by default. Confirm the actual public guest Wi-Fi egress in the isolated floor test. Never exempt an entire Internet address family.
- The account cap survives sign-out, the visit cookie expiring, and deletion of saved history. Device and network checks are only best effort for anonymous guests. Shared outside IPs are intentionally subject to one new visit per venue day.
- Valid scans do not increment counters; an already locked IP receives the same response as an invalid credential. The membership and daily QR counters are separate. Clear expired throttle records only after both windowEnd and lockedUntil have passed; the table's windowEnd index supports operator retention.
- Build the legacy static guest copy with `npx tsx scripts/build-spirit-vault-static.ts <new-output.html>`; do not inline the source manually. This does not upload to Bluehost.
