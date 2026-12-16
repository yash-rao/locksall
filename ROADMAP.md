# LocksAll delivery plan

Work through one numbered requirement at a time. Each line describes how to verify it. All bank operations remain simulations until issuer approval and integration testing.

## 1. Interactive wallet (merged)
- Browse masked test cards on the dashboard by touch, keyboard or buttons. Keep the compact list for direct selection.
- Show status and issuer without exposing more than four digits. Opening a drill selects only the chosen active card. Users can review the selection or cancel without changing any card.
- Handle empty wallets, locked cards and reduced motion. Test mobile and desktop layouts.

## 2. Visual feedback (merged)
- Freeze and thaw a card only after its simulated bank confirms the change. Keep timeouts distinct and respect reduced motion and haptic preferences.
- Confirm a mixed result only animates successful changes. Reloading should show static frost.

## 3. Dark mode (merged)
- Support light, dark and system themes. Remember the choice and check text contrast on all screens.
- Verify system changes, reloads, tab sync and reduced motion.

## 4. Account security (current)
- Enroll and remove passkeys. Require device verification and confirm sign-in returns to the intended page.
- Enable authenticator codes for password sign-in. Save the recovery codes and verify each works once.
- End another session and check that its next protected request is denied. Test email reset with a local mail server.
- See README.md for the required database and origin configuration.

## Next increments
5. **Practice feedback.** Summarize missed responses, time to confirmation and checklist completion. Explain each recommendation without implying real financial protection.
6. **Emergency planning.** Save named wallet groups and a travel backup card. Preview exactly which cards an emergency action would affect.
7. **Trusted contacts.** Require invitation acceptance and revocable permissions. Test alerts with a sandbox before enabling any real delivery.
8. **Mobile access.** Offer installable offline instructions. Keep sensitive data out of caches. Add opt-in notifications separately.
9. **Issuer readiness.** Test durable jobs, duplicate delivery, signed callbacks, reconciliation and operational alerts against a sandbox. Live activation requires issuer authorization and a separate review.
